// Shifts, drawer, manager PIN, end of day and availability through the real routes, with a stand-in database. Run: npm run test:shifts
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
  products: [{ id: 1, sku: 'A', name: 'Latte', price: 2, isActive: true, categoryId: 1, recipe: [] }],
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
  setting: { findUnique: async () => db.setting },
  outlet: { findFirst: async () => ({ id: 1 }) },
  product: { findMany: async () => db.products, findUnique: async ({ where }) => db.products.find((p) => p.id === where.id) || null, update: async ({ where, data }) => Object.assign(db.products.find((p) => p.id === where.id), data) },
  category: { findMany: async () => [], findUnique: async () => null },
  customer: { findUnique: async () => null },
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
    update: async ({ where, data, include }) => { const o = db.orders.find((x) => x.id === where.id); Object.assign(o, data); return include?.lines ? { ...o, lines: db.lines.filter((l) => l.orderId === o.id) } : o; },
  },
  orderLine: {
    updateMany: async ({ where, data }) => { db.lines.filter((l) => l.orderId === where.orderId).forEach((l) => Object.assign(l, data)); return {}; },
    update: async ({ where, data }) => Object.assign(db.lines.find((l) => l.id === where.id), data),
    deleteMany: async ({ where }) => { db.lines = db.lines.filter((l) => !where.id.in.includes(l.id)); return {}; },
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

try {
  // ---- no shift, no payment ----
  assert.equal((await call('CASHIER', 'GET', '/api/shifts/current')).body.shift, null);
  const blocked = await sell('CASHIER');
  assert.equal(blocked.status, 400); assert.match(blocked.body.error || blocked.body.message || '', /Open your shift/);
  assert.equal(await status('KITCHEN_STAFF', 'GET', '/api/shifts/current'), 403);

  // ---- opening cash is required, zero is fine ----
  assert.equal(await status('CASHIER', 'POST', '/api/shifts/open', { openingCash: '' }), 400);
  assert.equal(await status('CASHIER', 'POST', '/api/shifts/open', {}), 400);
  assert.equal(await status('CASHIER', 'POST', '/api/shifts/open', { openingCash: -5 }), 400);
  const opened = await call('CASHIER', 'POST', '/api/shifts/open', { openingCash: 0 });
  assert.equal(opened.status, 201); assert.equal(opened.body.openingCash, 0); assert.equal(opened.body.expectedCash, 0);
  assert.equal(await status('CASHIER', 'POST', '/api/shifts/open', { openingCash: 10 }), 400, 'only one open shift');

  // ---- sales land in the shift ----
  const paid = await sell('CASHIER');
  assert.equal(paid.status, 200, JSON.stringify(paid.body));
  assert.equal(db.orders.find((o) => o.paymentMethod === 'cash').shiftId, 1);
  let now = (await call('CASHIER', 'GET', '/api/shifts/current')).body.shift;
  assert.equal(now.cashSales, 4.2); assert.equal(now.expectedCash, 4.2); assert.equal(now.bills, 1);
  await sell('CASHIER', 'card');
  now = (await call('CASHIER', 'GET', '/api/shifts/current')).body.shift;
  assert.equal(now.expectedCash, 4.2, 'card money is not in the drawer'); assert.equal(now.sales, 8.4);

  // ---- drawer: pay in, pay out with a manager PIN ----
  assert.equal(await status('CASHIER', 'POST', '/api/shifts/current/movement', { type: 'IN', amount: 5 }), 400, 'a reason is needed');
  assert.equal(await status('CASHIER', 'POST', '/api/shifts/current/movement', { type: 'IN', amount: 5, reason: 'Float top-up' }), 201);
  const noPin = await call('CASHIER', 'POST', '/api/shifts/current/movement', { type: 'OUT', amount: 2, reason: 'Milk' });
  assert.equal(noPin.status, 400, 'a cashier needs a manager PIN to pay out');
  assert.equal(await status('CASHIER', 'POST', '/api/me/pin', { pin: '1234', password: 'secret' }), 403, 'a cashier cannot hold a PIN');
  assert.equal(await status('MANAGER', 'POST', '/api/me/pin', { pin: '12', password: 'secret' }), 400);
  assert.equal(await status('MANAGER', 'POST', '/api/me/pin', { pin: '1234', password: 'wrong' }), 403);
  assert.equal(await status('MANAGER', 'POST', '/api/me/pin', { pin: '1234', password: 'secret' }), 200);
  assert.ok(db.users.find((u) => u.role === 'MANAGER').pinHash && !db.users.find((u) => u.role === 'MANAGER').pinHash.includes('1234'), 'only a hash is stored');
  assert.equal(await status('CASHIER', 'POST', '/api/shifts/current/movement', { type: 'OUT', amount: 2, reason: 'Milk', managerPin: '9999' }), 403);
  const out = await call('CASHIER', 'POST', '/api/shifts/current/movement', { type: 'OUT', amount: 2, reason: 'Milk', managerPin: '1234' });
  assert.equal(out.status, 201); assert.equal(out.body.approvedByName, 'MANAGER');
  assert.equal(await status('CASHIER', 'POST', '/api/shifts/current/movement', { type: 'OUT', amount: 500, reason: 'Too much', managerPin: '1234' }), 400, 'not more than the drawer holds');
  now = (await call('CASHIER', 'GET', '/api/shifts/current')).body.shift;
  assert.equal(now.payIn, 5); assert.equal(now.payOut, 2); assert.equal(now.expectedCash, 7.2); // 0 + 4.2 + 5 - 2

  // ---- spot check, then close ----
  const check = await call('CASHIER', 'POST', '/api/shifts/current/check', { counted: 7 });
  assert.equal(check.body.expectedCash, 7.2); assert.equal(check.body.difference, -0.2);
  assert.equal(await status('CASHIER', 'POST', '/api/shifts/current/close', { counted: 7 }), 400, 'a difference needs a note');
  assert.equal(await status('CASHIER', 'POST', '/api/shifts/current/close', { counted: '' }), 400);
  const closed = await call('CASHIER', 'POST', '/api/shifts/current/close', { counted: 7, note: 'Gave 0.200 change short' });
  assert.equal(closed.status, 200); assert.equal(closed.body.status, 'CLOSED'); assert.equal(closed.body.difference, -0.2); assert.equal(closed.body.countedCash, 7);
  assert.equal((await sell('CASHIER')).status, 400, 'closed shift cannot take payment');
  assert.equal(await status('CASHIER', 'POST', '/api/shifts/current/close', { counted: 7 }), 400);

  // ---- a manager pays out without a PIN; a second cashier shift stays open ----
  assert.equal(await status('MANAGER', 'POST', '/api/shifts/open', { openingCash: 20 }), 201);
  assert.equal(await status('MANAGER', 'POST', '/api/shifts/current/movement', { type: 'OUT', amount: 3, reason: 'Ice' }), 201);

  // ---- end of day ----
  assert.equal(await status('CASHIER', 'POST', '/api/days/close', {}), 403);
  assert.equal(await status('CASHIER', 'GET', '/api/days/summary'), 403);
  const sum = await call('MANAGER', 'GET', '/api/days/summary');
  assert.equal(sum.body.shiftCount, 2); assert.equal(sum.body.open, 1); assert.equal(sum.body.sales, 8.4);
  assert.equal(sum.body.byMethod.find((m) => m.key === 'card').amount, 4.2);
  assert.equal((await call('MANAGER', 'POST', '/api/days/close', {})).status, 400, 'a shift is still open');
  assert.equal(await status('MANAGER', 'POST', '/api/shifts/current/close', { counted: 17 }), 200);
  assert.equal((await call('MANAGER', 'GET', '/api/shifts')).body.shifts.length, 2);
  assert.equal((await call('CASHIER', 'GET', '/api/shifts')).body.shifts.length, 1, 'a cashier sees only their own');
  assert.equal(await status('MANAGER', 'POST', '/api/days/close', { note: 'ok' }), 201);
  assert.equal(await status('MANAGER', 'POST', '/api/days/close', {}), 400, 'already closed');
  assert.ok(db.days[0].snapshot.includes('"sales":8.4'));

  // ---- availability from the till ----
  const list = await call('CASHIER', 'GET', '/api/availability');
  assert.deepEqual(list.body.map((i) => i.name), ['Milk'], 'only ingredients used in recipes');
  assert.equal((await call('CASHIER', 'PATCH', '/api/availability/ingredients/1', { available: false })).body.available, false);
  assert.equal(db.ingredients[0].isActive, false);
  assert.equal(await status('CASHIER', 'PATCH', '/api/availability/ingredients/1', { available: 'no' }), 400);
  assert.equal(await status('KITCHEN_STAFF', 'PATCH', '/api/availability/ingredients/1', { available: true }), 403);
  assert.ok(db.audit.some((a) => a.action === 'INGREDIENT_SOLD_OUT') && db.audit.some((a) => a.action === 'CASH_PAY_OUT'));

  // ---- a sold-out product cannot be ordered ----
  assert.equal((await call('CASHIER', 'PATCH', '/api/availability/products/1', { available: false })).body.available, false);
  assert.equal((await call('CASHIER', 'GET', '/api/availability/products')).body[0].available, false);
  const refused = await call('CASHIER', 'POST', '/api/orders', { type: 'TAKEAWAY', lines: [{ productId: 1, qty: 1, quantities: {} }] });
  assert.equal(refused.status, 400); assert.match(JSON.stringify(refused.body), /Latte is sold out/);
  assert.equal(await status('KITCHEN_STAFF', 'PATCH', '/api/availability/products/1', { available: true }), 403);
  assert.equal((await call('CASHIER', 'PATCH', '/api/availability/products/1', { available: true })).body.available, true);
  assert.equal(await status('CASHIER', 'POST', '/api/orders', { type: 'TAKEAWAY', lines: [{ productId: 1, qty: 1, quantities: {} }] }), 201);

  // ---- move a table ----
  const seated = await call('CASHIER', 'POST', '/api/orders', { type: 'DINE_IN', tableNo: '2', lines: [{ productId: 1, qty: 1, quantities: {} }] });
  await call('CASHIER', 'POST', '/api/orders', { type: 'DINE_IN', tableNo: '3', lines: [{ productId: 1, qty: 1, quantities: {} }] });
  assert.equal(await status('CASHIER', 'POST', '/api/tables/move', { from: '2', to: '3' }), 400, 'busy table');
  assert.equal(await status('CASHIER', 'POST', '/api/tables/move', { from: '2', to: '99' }), 400);
  assert.equal(await status('CASHIER', 'POST', '/api/tables/move', { from: '4', to: '5' }), 400, 'nothing to move');
  assert.equal(await status('KITCHEN_STAFF', 'POST', '/api/tables/move', { from: '2', to: '5' }), 403);
  assert.equal((await call('CASHIER', 'POST', '/api/tables/move', { from: '2', to: '5' })).body.moved, 1);
  assert.equal(db.orders.find((o) => o.id === seated.body.id).tableNo, '5');

  // ---- merge two tables ----
  const seat = async (tableNo) => (await call('CASHIER', 'POST', '/api/orders', { type: 'DINE_IN', tableNo, lines: [{ productId: 1, qty: 1, quantities: {} }] })).body;
  const merge = (from, to, role = 'CASHIER') => call(role, 'POST', '/api/tables/merge', { from, to });
  const keep = await seat('7');
  const gone = await seat('8');
  assert.equal((await merge('8', '8')).status, 400);
  assert.equal((await merge('9', '7')).status, 400, 'nothing to merge');
  assert.equal((await merge('8', '7', 'KITCHEN_STAFF')).status, 403);
  db.orders.find((o) => o.id === gone.id).status = 'IN_PREPARATION';
  assert.match(JSON.stringify((await merge('8', '7')).body), /different stages/);
  db.orders.find((o) => o.id === gone.id).status = 'NEW';
  // One order has 10% off, the other none: the discount is kept as money.
  Object.assign(db.orders.find((o) => o.id === gone.id), { discountPercent: 10, discount: 0.2, tax: 0.09, total: 1.89 });
  const merged = await merge('8', '7');
  assert.equal(merged.status, 200, JSON.stringify(merged.body));
  assert.equal(merged.body.order.id, keep.id);
  assert.deepEqual(merged.body.mergedIds, [gone.id]);
  assert.equal(merged.body.order.lines.length, 2);
  assert.deepEqual(merged.body.order.totals, { subtotal: 4, discount: 0.2, tax: 0.19, total: 3.99, promoDiscount: 0, pointsDiscount: 0 });
  assert.equal(merged.body.order.discountPercent, 0);
  assert.equal(merged.body.order.discountAmount, 0.2);
  const emptied = db.orders.find((o) => o.id === gone.id);
  assert.equal(emptied.status, 'CANCELLED');
  assert.equal(emptied.total, 0);
  assert.equal(emptied.cancelReason, `Merged into #${keep.number}`);

  // ---- split a bill ----
  const big = (await call('CASHIER', 'POST', '/api/orders', { type: 'DINE_IN', tableNo: '11', lines: [{ productId: 1, qty: 3, quantities: {} }] })).body;
  const split = (items, role = 'CASHIER') => call(role, 'POST', `/api/orders/${big.id}/split`, { items });
  const lineId = big.lines[0].id;
  assert.equal((await split([{ lineId, qty: 3 }])).status, 400, 'the first bill cannot be emptied');
  assert.equal((await split([])).status, 400);
  assert.equal((await split([{ lineId, qty: 4 }])).status, 400);
  assert.equal((await split([{ lineId, qty: 1 }], 'KITCHEN_STAFF')).status, 403);
  const stored = db.orders.find((o) => o.id === big.id);
  stored.discountAmount = 0.5;
  assert.match(JSON.stringify((await split([{ lineId, qty: 1 }])).body), /fixed discount/);
  Object.assign(stored, { discountAmount: 0, discountPercent: 10 });
  const parts = await split([{ lineId, qty: 1 }]);
  assert.equal(parts.status, 201, JSON.stringify(parts.body));
  assert.deepEqual(parts.body.order.lines.map((l) => l.qty), [2]);
  assert.deepEqual(parts.body.newOrder.lines.map((l) => l.qty), [1]);
  assert.equal(parts.body.newOrder.tableNo, '11');
  assert.equal(parts.body.newOrder.status, 'NEW');
  assert.equal(parts.body.newOrder.discountPercent, 10);
  assert.equal(parts.body.order.totals.total, 3.78);
  assert.equal(parts.body.newOrder.totals.total, 1.89);
  console.log('shifts-flow: all checks passed');
} finally {
  server.close();
}
