// Discount presets through the real routes, with a stand-in database. Run: npm run test:discounts
import express from 'express';
import cors from 'cors';
import jwt from 'jsonwebtoken';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { ROLE_KEYS } from '../../shared/permissions.js';

const db = {
  setting: { id: 1, shopName: 'T', currencyCode: 'OMR', decimals: 3, taxName: 'VAT', taxPercent: 5, tableCount: 12 },
  users: ROLE_KEYS.map((role, i) => ({ id: i + 1, username: role.toLowerCase(), name: role, role, isActive: true, outletId: null })),
  products: [{ id: 1, sku: 'A', name: 'Latte', price: 2, isActive: true, categoryId: 1, recipe: [] }],
  presets: [
    { id: 1, name: 'Staff Discount 30%', percent: 30, isActive: true },
    { id: 2, name: 'Cafe Samples 100%', percent: 100, isActive: true },
    { id: 3, name: 'Old Offer 5%', percent: 5, isActive: false },
  ],
  orders: [], lines: [], audit: [],
};
let oid = 0;
const prisma = {
  user: { findUnique: async ({ where }) => db.users.find((u) => (where.id ? u.id === where.id : u.username === where.username)) || null },
  rolePermission: { findUnique: async () => null, findMany: async () => [] },
  auditLog: { create: async ({ data }) => { db.audit.push(data); return data; } },
  setting: { findUnique: async () => db.setting },
  outlet: { findFirst: async () => ({ id: 1 }) },
  product: { findMany: async () => db.products, findUnique: async ({ where }) => db.products.find((p) => p.id === where.id) || null },
  category: { findMany: async () => [], findUnique: async () => null },
  customer: { findUnique: async () => null },
  promotion: { findMany: async () => [], findFirst: async () => null, updateMany: async () => ({ count: 0 }) },
  loyaltyProgram: { findMany: async () => [], findFirst: async () => null },
  discountPreset: {
    findMany: async () => db.presets.map((p) => ({ ...p })),
    findUnique: async ({ where }) => { const p = db.presets.find((x) => x.id === where.id); return p ? { ...p } : null; },
    findFirst: async ({ where }) => { const p = db.presets.find((x) => x.name === where.name); return p ? { ...p } : null; },
    create: async ({ data }) => { const p = { id: db.presets.length + 1, ...data }; db.presets.push(p); return { ...p }; },
    update: async ({ where, data }) => { const p = db.presets.find((x) => x.id === where.id); Object.assign(p, data); return { ...p }; },
  },
  order: {
    create: async ({ data }) => {
      const { lines, ...rest } = data; const id = ++oid;
      const order = { id, createdAt: new Date(), paymentMethod: null, pointsRedeemed: 0, pointsDiscount: 0, pointsEarned: 0, ...rest };
      db.orders.push(order); db.lines.push(...lines.create.map((l, i) => ({ id: id * 100 + i, orderId: id, isFree: false, ...l })));
      return { ...order, lines: db.lines.filter((l) => l.orderId === id) };
    },
    findUnique: async ({ where }) => { const o = db.orders.find((x) => x.id === where.id); return o ? { ...o, lines: db.lines.filter((l) => l.orderId === o.id) } : null; },
  },
  $transaction: async (fn) => fn(prisma),
};

const secret = 'x'.repeat(32);
const server = createApp(prisma, { express, cors, jwtSecret: secret }).listen(0);
const base = `http://localhost:${server.address().port}`;
const as = (role) => jwt.sign({ sub: db.users.find((u) => u.role === role).id }, secret);
// A cashier's discount needs a manager's approval: the tests hand the cashier a token a manager's PIN would have given.
const approved = (role, url, body) => (role === 'CASHIER' && url === '/api/orders' && body && (body.discountPercent || body.discountPresetId || body.discountAmount) && !body.approvalToken
  ? { ...body, approvalToken: jwt.sign({ t: 'approval', action: 'discount', uid: db.users.find((u) => u.role === 'CASHIER').id, aid: 1, an: 'Manager' }, secret) } : body);
const call = async (role, method, url, body) => {
  body = approved(role, url, body);
  const res = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${as(role)}` }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, body: await res.json().catch(() => null) };
};
const status = async (...a) => (await call(...a)).status;
const order = (role, extra) => call(role, 'POST', '/api/orders', { type: 'TAKEAWAY', lines: [{ productId: 1, qty: 2, quantities: {} }], ...extra });

try {
  // ---- the list ----
  const cashierList = await call('CASHIER', 'GET', '/api/discount-presets');
  assert.equal(cashierList.status, 200);
  assert.deepEqual(cashierList.body.map((p) => p.name), ['Cafe Samples 100%', 'Staff Discount 30%'].sort((a, b) => db.presets.find((x) => x.name === a).percent - db.presets.find((x) => x.name === b).percent), 'a cashier sees only active presets');
  assert.equal((await call('MANAGER', 'GET', '/api/discount-presets')).body.length, 3, 'a manager also sees switched-off ones');
  assert.equal(await status('KITCHEN_STAFF', 'GET', '/api/discount-presets'), 403);
  assert.equal(await status('CASHIER', 'POST', '/api/discount-presets', { name: 'X', percent: 5 }), 403);
  assert.equal(await status('CASHIER', 'PUT', '/api/discount-presets/1', { name: 'X', percent: 5 }), 403);

  // ---- managing ----
  assert.equal(await status('MANAGER', 'POST', '/api/discount-presets', { name: '', percent: 5 }), 400);
  assert.equal(await status('MANAGER', 'POST', '/api/discount-presets', { name: 'Free', percent: 0 }), 400);
  assert.equal(await status('MANAGER', 'POST', '/api/discount-presets', { name: 'Too much', percent: 101 }), 400);
  assert.equal(await status('MANAGER', 'POST', '/api/discount-presets', { name: 'Staff Discount 30%', percent: 10 }), 400, 'names are unique');
  const made = await call('MANAGER', 'POST', '/api/discount-presets', { name: 'Cafe Discount 10%', percent: 10 });
  assert.equal(made.status, 201); assert.equal(made.body.percent, 10);
  assert.equal((await call('MANAGER', 'PUT', `/api/discount-presets/${made.body.id}`, { name: 'Cafe Discount 15%', percent: 15, isActive: true })).body.percent, 15);
  assert.equal(await status('MANAGER', 'PUT', '/api/discount-presets/99', { name: 'Z', percent: 5 }), 400);
  assert.ok(db.audit.some((a) => a.action === 'DISCOUNT_PRESET_CREATED'));

  // ---- using one on an order: 2 x 2.000 = 4.000, VAT 5% ----
  const plain = await order('CASHIER', {});
  assert.equal(plain.status, 201); assert.equal(plain.body.discountReason, ''); assert.equal(plain.body.totals.total, 4.2);
  const staff = await order('CASHIER', { discountPresetId: 1 });
  assert.equal(staff.status, 201);
  assert.equal(staff.body.discountPercent, 30); assert.equal(staff.body.discountReason, 'Staff Discount 30%'); assert.equal(staff.body.discountPresetId, 1);
  assert.equal(staff.body.totals.discount, 1.2); assert.equal(staff.body.totals.total, 2.94); // (4.000 - 1.200) x 1.05
  // the screen cannot send a different percentage under a preset's name
  const cheat = await order('CASHIER', { discountPresetId: 1, discountPercent: 90 });
  assert.equal(cheat.body.discountPercent, 30);
  // a custom percentage still works and has no preset name
  const custom = await order('CASHIER', { discountPercent: 10 });
  assert.equal(custom.body.discountPercent, 10); assert.equal(custom.body.discountReason, ''); assert.equal(custom.body.discountPresetId, null);
  // a fixed amount: 4.000 - 0.500 = 3.500, VAT 5% = 3.675
  const amt = await order('CASHIER', { discountAmount: 0.5 });
  assert.equal(amt.status, 201); assert.equal(amt.body.discountAmount, 0.5); assert.equal(amt.body.discountPercent, 0);
  assert.equal(amt.body.totals.discount, 0.5); assert.equal(amt.body.totals.total, 3.675);
  assert.equal((await order('CASHIER', { discountAmount: 50 })).body.totals.total, 0, 'never below zero');
  assert.equal((await order('CASHIER', { discountAmount: 1, discountPercent: 10 })).body.discountAmount, 0, 'a percentage wins');
  assert.equal((await order('KITCHEN_STAFF', { discountAmount: 1 })).status, 403, 'amount needs the discount permission too');
  // a 100% preset gives a zero bill
  const free = await order('CASHIER', { discountPresetId: 2 });
  assert.equal(free.body.totals.total, 0);
  // unknown, switched-off or not-allowed
  assert.equal((await order('CASHIER', { discountPresetId: 3 })).status, 400, 'switched off');
  assert.equal((await order('CASHIER', { discountPresetId: 99 })).status, 400);
  assert.equal((await order('KITCHEN_STAFF', { discountPresetId: 1 })).status, 403, 'needs the discount permission');
  console.log('discounts-flow: all checks passed');
} finally {
  server.close();
}
