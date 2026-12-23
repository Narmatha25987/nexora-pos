// Manager approval, void reasons, refunds, split payment, stock on sale and who handled an order, through the real routes with a stand-in database. Run: npm run test:pos
import express from 'express';
import cors from 'cors';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { ROLE_KEYS } from '../../shared/permissions.js';

const db = {
  setting: { id: 1, shopName: 'T', currencyCode: 'OMR', decimals: 3, taxName: 'VAT', taxPercent: 5, tableCount: 12 },
  users: ROLE_KEYS.map((role, i) => ({ id: i + 1, username: role.toLowerCase(), name: role, role, isActive: true, outletId: null, passwordHash: bcrypt.hashSync('secret', 4), pinHash: null })),
  products: [{ id: 1, sku: 'A', name: 'Latte', price: 2, isActive: true, categoryId: 1, recipe: [{ id: 7, ingredientId: 1, standardQty: 0.2, minQty: 0, maxQty: 1, stepQty: 0.1, stepPrice: 0.1, sortOrder: 1, ingredient: { name: 'Milk', unit: 'L', isActive: true, costPerUnit: 2 } }] }],
  stock: [],
  ingredients: [{ id: 1, name: 'Milk', unit: 'L', isActive: true, recipeItems: [{}] }, { id: 2, name: 'Unused', unit: 'kg', isActive: true, recipeItems: [] }],
  orders: [], lines: [], shifts: [], moves: [], days: [], audit: [],
};
let oid = 0;
const isNot = (v) => v && typeof v === 'object' && 'not' in v;
const match = (row, where = {}) => Object.entries(where).every(([k, v]) => {
  if (isNot(v)) return row[k] !== v.not;
  if (v && typeof v === 'object' && 'some' in v) return (row[k] || []).length > 0;
  return row[k] === v;
});
const prisma = {
  user: {
    findUnique: async ({ where }) => db.users.find((u) => (where.id ? u.id === where.id : u.username === where.username)) || null,
    findMany: async ({ where = {} } = {}) => db.users.filter((u) => u.isActive === where.isActive && (!where.pinHash || u.pinHash)),
    update: async ({ where, data }) => Object.assign(db.users.find((u) => u.id === where.id), data),
  },
  rolePermission: { findUnique: async () => null, findMany: async () => [] },
  auditLog: { create: async ({ data }) => { db.audit.push(data); return data; } },
  stockMovement: { create: async ({ data }) => { db.stock.push({ ...data }); return data; } },
  setting: { findUnique: async () => db.setting },
  outlet: { findFirst: async () => ({ id: 1 }) },
  product: { findMany: async () => db.products, findUnique: async ({ where }) => db.products.find((p) => p.id === where.id) || null },
  category: { findMany: async () => [], findUnique: async () => null },
  customer: { findUnique: async () => null, update: async () => ({ loyaltyPoints: 0 }) },
  promotion: { findMany: async () => [], findFirst: async () => null, updateMany: async () => ({ count: 0 }) },
  loyaltyProgram: { findMany: async () => [], findFirst: async () => null },
  loyaltyTransaction: { create: async () => ({}) },
  discountPreset: { findMany: async () => [], findUnique: async () => null },
  ingredient: {
    findMany: async ({ where = {} } = {}) => db.ingredients.filter((i) => match(i, where)),
    findUnique: async ({ where }) => db.ingredients.find((i) => i.id === where.id) || null,
    update: async ({ where, data }) => Object.assign(db.ingredients.find((i) => i.id === where.id), data),
  },
  shift: {
    create: async ({ data }) => { const s = { id: db.shifts.length + 1, status: 'OPEN', openedAt: new Date(), closedAt: null, expectedCash: null, countedCash: null, difference: null, closeNote: null, ...data }; db.shifts.push(s); return { ...s }; },
    findFirst: async ({ where }) => { const s = db.shifts.find((x) => match(x, where)); return s ? { ...s } : null; },
    findUnique: async ({ where }) => { const s = db.shifts.find((x) => x.id === where.id); return s ? { ...s } : null; },
    findMany: async ({ where = {} } = {}) => db.shifts.filter((x) => match(x, where)).map((s) => ({ ...s })),
    updateMany: async ({ where, data }) => { const s = db.shifts.find((x) => match(x, where)); if (!s) return { count: 0 }; Object.assign(s, data); return { count: 1 }; },
  },
  cashMovement: {
    create: async ({ data }) => { const m = { id: db.moves.length + 1, createdAt: new Date(), ...data }; db.moves.push(m); return { ...m }; },
    findMany: async ({ where = {} } = {}) => db.moves.filter((m) => match(m, where)).map((m) => ({ ...m })),
  },
  dayClose: {
    findUnique: async ({ where }) => db.days.find((d) => d.businessDay === where.businessDay) || null,
    create: async ({ data }) => { const d = { id: db.days.length + 1, closedAt: new Date(), ...data }; db.days.push(d); return d; },
  },
  order: {
    create: async ({ data }) => {
      const { lines, ...rest } = data; const id = ++oid;
      const order = { id, createdAt: new Date(), paymentMethod: null, pointsRedeemed: 0, pointsDiscount: 0, pointsEarned: 0, promoDiscount: 0, shiftId: null, ...rest };
      db.orders.push(order); db.lines.push(...lines.create.map((l, i) => ({ id: id * 100 + i, orderId: id, isFree: false, ...l })));
      return { ...order, lines: db.lines.filter((l) => l.orderId === id) };
    },
    findUnique: async ({ where }) => { const o = db.orders.find((x) => x.id === where.id); return o ? { ...o, lines: db.lines.filter((l) => l.orderId === o.id) } : null; },
    findMany: async ({ where = {} } = {}) => db.orders.filter((o) => match(o, where)).map((o) => ({ ...o })),
    updateMany: async ({ where, data }) => { const o = db.orders.find((x) => x.id === where.id && (x.paymentMethod ?? null) === where.paymentMethod); if (!o) return { count: 0 }; Object.assign(o, data); return { count: 1 }; },
    update: async ({ where, data }) => { const o = db.orders.find((x) => x.id === where.id); Object.assign(o, data); return { ...o, lines: db.lines.filter((l) => l.orderId === o.id) }; },
  },
  $transaction: async (fn) => fn(prisma),
};

const secret = 'x'.repeat(32);
const server = createApp(prisma, { express, cors, jwtSecret: secret }).listen(0);
const base = `http://localhost:${server.address().port}`;
const as = (role) => jwt.sign({ sub: db.users.find((u) => u.role === role).id }, secret);
const call = async (role, method, url, body) => {
  const res = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${as(role)}` }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, body: await res.json().catch(() => null) };
};
const status = async (...a) => (await call(...a)).status;
const sell = async (role, method = 'cash') => {
  const o = await call(role, 'POST', '/api/orders', { type: 'TAKEAWAY', lines: [{ productId: 1, qty: 2, quantities: {} }] }); // 2 x 2.000 + 5% = 4.200
  assert.equal(o.status, 201);
  return call(role, 'POST', `/api/orders/${o.body.id}/payment`, { method, received: 5 });
};

const sale = async (role, extra = {}) => {
  const o = await call(role, 'POST', '/api/orders', { type: 'TAKEAWAY', lines: [{ productId: 1, qty: 2, quantities: {} }], ...extra }); // 2 x 2.000 + 5% = 4.200
  assert.equal(o.status, 201, JSON.stringify(o.body));
  return o.body;
};
const pay = (role, id, body) => call(role, 'POST', `/api/orders/${id}/payment`, body);
const approve = async (role, action, pin) => (await call(role, 'POST', '/api/approvals', { action, pin })).body.token;

try {
  await call('CASHIER', 'POST', '/api/shifts/open', { openingCash: 10 });
  await call('MANAGER', 'POST', '/api/me/pin', { pin: '1234', password: 'secret' });

  // ---- a cashier's discount needs a manager PIN ----
  assert.equal(await status('CASHIER', 'POST', '/api/orders', { type: 'TAKEAWAY', lines: [{ productId: 1, qty: 1, quantities: {} }], discountPercent: 10 }), 403, 'no approval, no discount');
  assert.equal(await status('CASHIER', 'POST', '/api/approvals', { action: 'discount', pin: '9999' }), 403, 'wrong PIN');
  assert.equal(await status('CASHIER', 'POST', '/api/approvals', { action: 'steal', pin: '1234' }), 400, 'unknown action');
  const token = await approve('CASHIER', 'discount', '1234');
  assert.ok(token);
  const disc = await sale('CASHIER', { discountPercent: 10, approvalToken: token });
  assert.equal(disc.discountApprovedBy, 'MANAGER'); assert.equal(disc.createdByName, 'CASHIER');
  assert.equal(await status('CASHIER', 'POST', '/api/orders', { type: 'TAKEAWAY', lines: [{ productId: 1, qty: 1, quantities: {} }], discountPercent: 10, approvalToken: await approve('CASHIER', 'void', '1234') }), 403, 'a void approval is not a discount approval');
  const mgr = await call('MANAGER', 'POST', '/api/approvals', { action: 'discount' });
  assert.equal(mgr.body.token, null, 'a manager needs no PIN');
  assert.equal(await status('MANAGER', 'POST', '/api/orders', { type: 'TAKEAWAY', lines: [{ productId: 1, qty: 1, quantities: {} }], discountPercent: 10 }), 201);

  // ---- void needs a reason, and approval once the order was sent ----
  const toVoid = await sale('CASHIER');
  assert.equal(await status('CASHIER', 'PATCH', `/api/orders/${toVoid.id}/status`, { status: 'CANCELLED' }), 400, 'a reason is needed');
  assert.equal(await status('CASHIER', 'PATCH', `/api/orders/${toVoid.id}/status`, { status: 'CANCELLED', reason: 'Wrong item' }), 403, 'a sent order needs a manager');
  const voided = await call('CASHIER', 'PATCH', `/api/orders/${toVoid.id}/status`, { status: 'CANCELLED', reason: 'Wrong item', approvalToken: await approve('CASHIER', 'void', '1234') });
  assert.equal(voided.status, 200); assert.equal(voided.body.cancelReason, 'Wrong item'); assert.equal(voided.body.cancelledByName, 'CASHIER');

  // ---- stock leaves when a bill is paid ----
  const withExtra = await sale('CASHIER', { lines: [{ productId: 1, qty: 2, quantities: { 7: 0.4 } }] }); // 0.4 L milk per cup, 2 cups
  assert.equal(db.stock.length, 0, 'nothing leaves stock before payment');
  assert.equal((await pay('CASHIER', withExtra.id, { method: 'card' })).status, 200);
  assert.equal(db.stock.length, 1); assert.equal(db.stock[0].qty, -0.8); assert.equal(db.stock[0].type, 'CONSUMPTION'); assert.equal(db.stock[0].refType, 'ORDER');
  const plain = await sale('CASHIER');
  await pay('CASHIER', plain.id, { method: 'cash', received: 5 });
  assert.equal(db.stock.at(-1).qty, -0.4); // 2 cups x 0.2 L

  // ---- split payment ----
  const split = await sale('CASHIER'); // 4.200
  assert.equal((await pay('CASHIER', split.id, { method: 'split', payments: [{ method: 'cash', amount: 2 }, { method: 'card', amount: 2 }] })).status, 400, 'does not cover the bill');
  assert.equal((await pay('CASHIER', split.id, { method: 'split', payments: [{ method: 'card', amount: 3 }, { method: 'wallet', amount: 2 }] })).status, 400, 'only cash may be more');
  const paidSplit = await pay('CASHIER', split.id, { method: 'split', payments: [{ method: 'cash', amount: 3 }, { method: 'card', amount: 2, reference: 'A12' }] });
  assert.equal(paidSplit.status, 200, JSON.stringify(paidSplit.body));
  assert.equal(paidSplit.body.payment.method, 'split'); assert.equal(paidSplit.body.payment.change, 0.8);
  assert.deepEqual(paidSplit.body.payment.splits.map((p) => [p.method, p.amount]), [['cash', 2.2], ['card', 2]]);
  assert.equal(paidSplit.body.paidByName, 'CASHIER');
  let shift = (await call('CASHIER', 'GET', '/api/shifts/current')).body.shift;
  const cashBefore = shift.cashSales;
  assert.ok(Math.abs(cashBefore - (4.2 + 2.2)) < 1e-9, 'cash part of a split bill goes in the drawer: ' + cashBefore); // plain cash sale 4.2 + split cash 2.2
  assert.ok(Math.abs(shift.byMethod.find((m) => m.key === 'card').amount - (4.62 + 2)) < 1e-9, 'card parts counted'); // 2 cups with extra milk 4.620 + split card 2

  // ---- refund: reason, approval, cash back out of the drawer ----
  assert.equal(await status('CASHIER', 'POST', `/api/orders/${plain.id}/refund`, { reason: 'Stale' }), 403, 'a cashier needs a manager PIN');
  assert.equal(await status('CASHIER', 'POST', `/api/orders/${plain.id}/refund`, { approvalToken: await approve('CASHIER', 'refund', '1234') }), 400, 'a reason is needed');
  const expectedBefore = shift.expectedCash;
  const refunded = await call('CASHIER', 'POST', `/api/orders/${plain.id}/refund`, { reason: 'Stale bread', approvalToken: await approve('CASHIER', 'refund', '1234') });
  assert.equal(refunded.status, 200, JSON.stringify(refunded.body)); assert.equal(refunded.body.cashBack, 4.2);
  shift = (await call('CASHIER', 'GET', '/api/shifts/current')).body.shift;
  assert.ok(Math.abs(shift.expectedCash - (expectedBefore - 4.2)) < 1e-9, 'the refund left the drawer');
  const refundedOrder = db.orders.find((o) => o.id === plain.id);
  assert.equal(refundedOrder.status, 'CANCELLED'); assert.equal(refundedOrder.refundReason, 'Stale bread'); assert.equal(refundedOrder.cancelApprovedByName, 'MANAGER');
  assert.equal(await status('CASHIER', 'POST', `/api/orders/${plain.id}/refund`, { reason: 'Again', approvalToken: await approve('CASHIER', 'refund', '1234') }), 400, 'only once');
  assert.equal(await status('CASHIER', 'POST', `/api/orders/${toVoid.id}/refund`, { reason: 'x', approvalToken: await approve('CASHIER', 'refund', '1234') }), 400, 'an unpaid order is cancelled, not refunded');
  assert.equal(await status('KITCHEN_STAFF', 'POST', `/api/orders/${split.id}/refund`, { reason: 'x' }), 403);

  console.log('pos-controls-flow: all checks passed');
} finally {
  server.close();
}
