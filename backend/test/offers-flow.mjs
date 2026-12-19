// Checks the promotions + loyalty flow end to end with a stand-in database (no PostgreSQL needed). Run: npm run test:offers
import express from 'express';
import cors from 'cors';
import jwt from 'jsonwebtoken';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';

const pick = (o, sel) => o; // (selects are ignored by the stand-in)
const db = {
  setting: { id: 1, shopName: 'T', currencyCode: 'OMR', decimals: 3, taxName: 'VAT', taxPercent: 5, tableCount: 12 },
  users: [{ id: 1, username: 'admin', name: 'Admin', role: 'ADMIN', isActive: true }],
  categories: [{ id: 1, name: 'Coffee', sortOrder: 0, isActive: true }, { id: 2, name: 'Bakery', sortOrder: 1, isActive: true }],
  products: [
    { id: 1, sku: 'A', name: 'Latte', price: 1.2, isActive: true, categoryId: 1, recipe: [] },
    { id: 2, sku: 'B', name: 'Croissant', price: 1.0, isActive: true, categoryId: 2, recipe: [] },
  ],
  customers: [{ id: 1, name: 'Ali', mobile: '96890000000', loyaltyPoints: 0 }],
  orders: [], lines: [], promotions: [], programs: [], txns: [],
};
let oid = 0;
const match = (row, where = {}) => Object.entries(where).every(([k, v]) => {
  if (k === 'OR') return v.some((w) => match(row, w));
  if (v && typeof v === 'object' && !(v instanceof Date)) {
    if ('in' in v) return v.in.includes(row[k]);
    if ('gte' in v) return row[k] >= v.gte;
    if ('not' in v) return row[k] !== v.not;
    return true;
  }
  return row[k] === v;
});
const num = (x) => x;
const prisma = {
  user: { findUnique: async ({ where }) => db.users.find((u) => u.id === where.id) || db.users.find((u) => u.username === where.username) || null },
  rolePermission: { findUnique: async () => null },
  auditLog: { create: async () => ({}) },
  setting: { findUnique: async () => db.setting },
  outlet: { findFirst: async () => ({ id: 1 }) },
  shift: { findFirst: async () => ({ id: 1 }) },
  product: {
    findMany: async ({ where = {} } = {}) => db.products.filter((p) => match(p, where)),
    findUnique: async ({ where }) => db.products.find((p) => p.id === where.id) || null,
  },
  category: { findUnique: async ({ where }) => db.categories.find((c) => c.id === where.id) || null, findMany: async () => db.categories },
  customer: {
    findUnique: async ({ where }) => db.customers.find((c) => c.id === where.id) || null,
    update: async ({ where, data }) => { const c = db.customers.find((x) => x.id === where.id); if (data.loyaltyPoints?.increment) c.loyaltyPoints += data.loyaltyPoints.increment; return { ...c }; },
    updateMany: async ({ where, data }) => {
      const c = db.customers.find((x) => x.id === where.id && x.loyaltyPoints >= where.loyaltyPoints.gte);
      if (!c) return { count: 0 };
      c.loyaltyPoints -= data.loyaltyPoints.decrement; return { count: 1 };
    },
  },
  promotion: {
    findMany: async ({ where = {} } = {}) => db.promotions.filter((p) => match(p, where)),
    findUnique: async ({ where }) => db.promotions.find((p) => p.id === where.id) || null,
    findFirst: async () => db.promotions.at(-1) || null,
    create: async ({ data }) => { const p = { id: db.promotions.length + 1, usageCount: 0, ...data }; db.promotions.push(p); return p; },
    updateMany: async ({ where, data }) => { const p = db.promotions.find((x) => x.id === where.id); if (p && data.usageCount) p.usageCount += data.usageCount.increment; return { count: p ? 1 : 0 }; },
  },
  loyaltyProgram: {
    findMany: async ({ where = {} } = {}) => db.programs.filter((p) => match(p, where)),
    findFirst: async () => db.programs.at(-1) || null,
    create: async ({ data }) => { const p = { id: db.programs.length + 1, pointsIssued: 0, pointsRedeemed: 0, ...data }; db.programs.push(p); return p; },
    update: async ({ where, data }) => { const p = db.programs.find((x) => x.id === where.id); for (const [k, v] of Object.entries(data)) { if (v?.increment) p[k] += v.increment; } return p; },
  },
  loyaltyTransaction: {
    create: async ({ data }) => { db.txns.push({ id: db.txns.length + 1, ...data }); },
    findFirst: async ({ where }) => db.txns.find((t) => match(t, where)) || null,
  },
  order: {
    create: async ({ data }) => {
      const { lines, ...rest } = data; const id = ++oid;
      const order = { id, createdAt: new Date(), paymentMethod: null, pointsRedeemed: 0, pointsDiscount: 0, pointsEarned: 0, ...rest };
      db.orders.push(order); db.lines.push(...lines.create.map((l, i) => ({ id: id * 100 + i, orderId: id, isFree: false, ...l })));
      return { ...order, lines: db.lines.filter((l) => l.orderId === id) };
    },
    findUnique: async ({ where }) => { const o = db.orders.find((x) => x.id === where.id); return o ? { ...o, lines: db.lines.filter((l) => l.orderId === o.id) } : null; },
    updateMany: async ({ where, data }) => { const o = db.orders.find((x) => x.id === where.id && (x.paymentMethod ?? null) === where.paymentMethod); if (!o) return { count: 0 }; Object.assign(o, data); return { count: 1 }; },
    update: async ({ where, data }) => { Object.assign(db.orders.find((x) => x.id === where.id), data); },
  },
  $transaction: async (fn) => fn(prisma),
};

const secret = 'x'.repeat(32);
const app = createApp(prisma, { express, cors, jwtSecret: secret });
const server = app.listen(0);
const base = `http://localhost:${server.address().port}`;
const token = jwt.sign({ sub: 1 }, secret);
const call = async (method, url, body) => {
  const r = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json() };
};
const ok = async (method, url, body) => { const r = await call(method, url, body); assert.ok(r.status < 300, `${method} ${url} -> ${r.status} ${JSON.stringify(r.body)}`); return r.body; };

const today = new Date().toISOString().slice(0, 10);
const later = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);

// Create an offer and a loyalty program through the real routes.
const promo = await ok('POST', '/api/promotions', { title: 'Coffee 25%', type: 'CATEGORY_DISCOUNT', categoryId: 1, discountPercent: 25, startDate: today, endDate: later });
assert.equal(promo.code, 'PROMO-0001');
await ok('POST', '/api/promotions', { title: 'B1G1', type: 'BUY_X_GET_Y', buyGetRows: [{ buyProductId: 2, buyQty: 2, getProductId: 2, getQty: 1 }], startDate: today, endDate: later });
const bad = await call('POST', '/api/promotions', { title: 'x', type: 'COUPON_DISCOUNT', startDate: today, endDate: later });
assert.equal(bad.status, 400);
const program = await ok('POST', '/api/loyalty/programs', { name: 'Points', earnPointsOn: 'total-bill', pointsType: 'fixed', pointsValue: 10, billAmount: 1, redemptionPoints: 100, redemptionAmount: 1, welcomePointsEnabled: true, welcomePointsValue: 50 });
assert.equal(program.code, 'LP-0001');

// Preview, then save an order: 2 Latte (25% off menu price) + 2 Croissant (buy 2 get 1 free).
const lines = [{ productId: 1, qty: 2, quantities: {} }, { productId: 2, qty: 2, quantities: {} }];
const preview = await ok('POST', '/api/offers/preview', { lines: lines.map((l) => ({ ...l, unitPrice: l.productId === 1 ? 1.2 : 1 })) });
assert.equal(preview.promoDiscount, 0.6);
assert.equal(preview.freeItems[0].qty, 1);

const order = await ok('POST', '/api/orders', { type: 'TAKEAWAY', lines, customerId: 1 });
assert.equal(order.totals.subtotal, 4.4);        // 2.4 + 2.0, the free croissant costs 0
assert.equal(order.totals.promoDiscount, 0.6);
assert.equal(order.lines.length, 3);
assert.ok(order.lines.some((l) => l.isFree && l.unitPrice === 0));
assert.equal(order.totals.total, 3.99);          // (4.4 - 0.6) * 1.05
console.log('order total', order.totals.total);

// Pay with 100 points. The customer has 0 points yet, so first try, then give some through an adjustment.
let r = await call('POST', `/api/orders/${order.id}/payment`, { method: 'cash', received: 10, redeemPoints: 100 });
assert.equal(r.status, 400);
await ok('POST', '/api/loyalty/customers/1/adjust', { points: 300, note: 'gift' });
assert.equal(db.customers[0].loyaltyPoints, 300);
const paid = await ok('POST', `/api/orders/${order.id}/payment`, { method: 'cash', received: 10, redeemPoints: 150 });
// 150 points = 1.500 off the pre-tax 3.800 => 2.300 + 5% = 2.415 -> 2.415 (rounded to baisa)
assert.equal(paid.totals.pointsDiscount, 1.5);
assert.equal(paid.totals.total, 2.415);
assert.equal(paid.pointsRedeemed, 150);
assert.equal(paid.pointsEarned, 24); // floor(2.415 x 10)
assert.equal(paid.pointsBalance, 300 - 150 + 50 + 24);
assert.equal(db.promotions[0].usageCount, 1);
assert.equal(db.txns.map((t) => t.type).join(','), 'ADJUST,REDEEM,WELCOME,EARN');
const again = await call('POST', `/api/orders/${order.id}/payment`, { method: 'cash', received: 10 });
assert.equal(again.status, 400);

// Credit bills earn nothing until they are settled.
const credit = await ok('POST', '/api/orders', { type: 'TAKEAWAY', lines: [{ productId: 1, qty: 1 }], customerId: 1 });
const before = db.customers[0].loyaltyPoints;
await ok('POST', `/api/orders/${credit.id}/payment`, { method: 'credit' });
assert.equal(db.customers[0].loyaltyPoints, before);
const settled = await ok('POST', `/api/orders/${credit.id}/payment`, { method: 'cash', received: 5 });
assert.ok(settled.pointsEarned > 0);

// A bill without a customer or with the programme off earns nothing and breaks nothing.
const walkin = await ok('POST', '/api/orders', { type: 'TAKEAWAY', lines: [{ productId: 2, qty: 1 }] });
const walkPaid = await ok('POST', `/api/orders/${walkin.id}/payment`, { method: 'cash', received: 5 });
assert.equal(walkPaid.pointsEarned, 0);

// Recipe prices are untouched: no offers at all gives the old totals.
db.promotions.forEach((p) => { p.isActive = false; });
const plain = await ok('POST', '/api/orders', { type: 'TAKEAWAY', lines: [{ productId: 1, qty: 1 }] });
assert.deepEqual([plain.totals.subtotal, plain.totals.promoDiscount, plain.totals.total], [1.2, 0, 1.26]);

console.log('ALL OK');
server.close();
