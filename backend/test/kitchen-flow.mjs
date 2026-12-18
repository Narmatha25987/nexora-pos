// Central kitchen through the real routes, with a stand-in database. Run: npm run test:kitchen
import express from 'express';
import cors from 'cors';
import jwt from 'jsonwebtoken';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { ROLE_KEYS } from '../../shared/permissions.js';

const db = {
  setting: { id: 1, shopName: 'Shop', currencyCode: 'OMR', decimals: 3, taxName: 'VAT', taxPercent: 5, tableCount: 12 },
  users: ROLE_KEYS.map((role, i) => ({ id: i + 1, username: role.toLowerCase(), name: role, role, isActive: true, outletId: null, createdAt: new Date() })),
  outlets: [
    { id: 1, code: 'MAIN', name: 'Main', isMain: true, isActive: true },
    { id: 2, code: 'B2', name: 'Branch', isMain: false, isActive: true },
    { id: 3, code: 'OFF', name: 'Closed', isMain: false, isActive: false },
  ],
  ingredients: [
    { id: 1, sku: 'FL', name: 'Flour', unit: 'g', costPerUnit: 0.001, category: 'Dry', reorderLevel: 500, isActive: true },
    { id: 2, sku: 'MK', name: 'Milk', unit: 'ml', costPerUnit: 0.0015, category: 'Dairy', reorderLevel: 0, isActive: true },
  ],
  products: [{ id: 1, name: 'Bread', recipe: [{ ingredientId: 1, standardQty: 500, yieldPercent: 100 }, { ingredientId: 2, standardQty: 100, yieldPercent: 50 }] }, { id: 2, name: 'Plain', recipe: [] }],
  reqs: [], rql: [], batches: [], mats: [], fmoves: [], dists: [], dl: [],
  moves: [], transfers: [], tlines: [], counts: [], clines: [], audit: [],
};
const sum = (rows) => rows.reduce((s, r) => s + Number(r.qty), 0);
const inWhere = (r, where = {}) => Object.entries(where).every(([k, v]) => {
  if (v && typeof v === 'object' && 'in' in v) return v.in.includes(r[k]);
  if (v && typeof v === 'object' && 'not' in v) return r[k] != null;
  return r[k] === v;
});
const find = (rows, where) => rows.find((r) => inWhere(r, where)) || null;
let ids = { rq: 1, rql: 1, b: 1, bm: 1, fm: 1, d: 1, dl: 1, m: 1, t: 1, tl: 1, c: 1, cl: 1 };
const prisma = {
  user: { findUnique: async ({ where }) => db.users.find((u) => (where.id ? u.id === where.id : u.username === where.username)) || null },
  rolePermission: { findUnique: async () => null, findMany: async () => [] },
  auditLog: { create: async ({ data }) => { db.audit.push(data); return data; } },
  outlet: { findMany: async ({ where } = {}) => db.outlets.filter((o) => inWhere(o, where)), findFirst: async ({ where } = {}) => find(db.outlets, where), findUnique: async ({ where }) => find(db.outlets, where) },
  ingredient: { findMany: async ({ where } = {}) => db.ingredients.filter((i) => inWhere(i, where)), findUnique: async ({ where }) => find(db.ingredients, where) },
  stockMovement: {
    groupBy: async ({ where }) => {
      const hit = db.moves.filter((m) => inWhere(m, where)); const g = new Map();
      for (const m of hit) { const k = `${m.outletId}:${m.ingredientId}`; g.set(k, [...(g.get(k) || []), m]); }
      return [...g].map(([k, rows]) => ({ outletId: rows[0].outletId, ingredientId: rows[0].ingredientId, _sum: { qty: sum(rows) } }));
    },
    create: async ({ data }) => { const row = { id: ids.m++, createdAt: new Date(), ...data }; db.moves.push(row); return row; },
    findMany: async ({ where, take = 1000 } = {}) => db.moves.filter((m) => inWhere(m, where) && (!where?.expiryDate || m.expiryDate)).sort((a, b) => b.id - a.id).slice(0, take),
  },
  stockTransfer: {
    create: async ({ data }) => { const t = { id: ids.t++, createdAt: new Date(), ...data }; db.transfers.push(t); return t; },
    findUnique: async ({ where }) => { const t = find(db.transfers, where); return t && { ...t, lines: db.tlines.filter((l) => l.transferId === t.id) }; },
    findMany: async () => db.transfers.map((t) => ({ ...t, lines: db.tlines.filter((l) => l.transferId === t.id) })).reverse(),
  },
  stockTransferLine: { create: async ({ data }) => { const l = { id: ids.tl++, ...data }; db.tlines.push(l); return l; } },
  stockCount: {
    create: async ({ data }) => { const c = { id: ids.c++, status: 'DRAFT', createdAt: new Date(), postedAt: null, ...data }; db.counts.push(c); return c; },
    findFirst: async ({ where }) => find(db.counts, where),
    findUnique: async ({ where }) => { const c = find(db.counts, where); return c && { ...c, lines: db.clines.filter((l) => l.countId === c.id) }; },
    findMany: async () => db.counts.map((c) => ({ ...c, lines: db.clines.filter((l) => l.countId === c.id) })).reverse(),
    update: async ({ where, data }) => Object.assign(find(db.counts, where), data),
  },
  stockCountLine: {
    create: async ({ data }) => { const l = { id: ids.cl++, countedQty: null, ...data }; db.clines.push(l); return l; },
    update: async ({ where, data }) => Object.assign(find(db.clines, where), data),
  },
  $transaction: async (fn) => fn(prisma),
};


const withKids = (rows, children) => (r) => ({ ...r, ...Object.fromEntries(Object.entries(children).map(([n, [list, fk]]) => [n, list.filter((c) => c[fk] === r.id)])) });
const doc = (rows, key, children = {}, defaults = {}) => ({
  create: async ({ data }) => { const r = { id: ids[key]++, createdAt: new Date(), ...defaults, ...data }; rows.push(r); return r; },
  update: async ({ where, data }) => Object.assign(find(rows, where), data),
  findFirst: async ({ where }) => find(rows, where),
  findUnique: async ({ where, include }) => { const r = find(rows, where); return r && (include ? withKids(rows, children)(r) : r); },
  findMany: async ({ where = {}, include } = {}) => rows.filter((r) => inWhere(r, where)).map((r) => (include ? withKids(rows, children)(r) : r)).reverse(),
});
const lineTable = (rows, key, defaults = {}) => ({
  create: async ({ data }) => { const r = { id: ids[key]++, ...defaults, ...data }; rows.push(r); return r; },
  update: async ({ where, data }) => Object.assign(find(rows, where), data),
});
Object.assign(prisma, {
  product: { findMany: async ({ where } = {}) => db.products.filter((p) => inWhere(p, where)), findUnique: async ({ where }) => find(db.products, where) },
  outletRequirement: doc(db.reqs, 'rq', { lines: [db.rql, 'requirementId'] }, { status: 'OPEN' }),
  requirementLine: lineTable(db.rql, 'rql', { sentQty: 0 }),
  productionBatch: doc(db.batches, 'b', { materials: [db.mats, 'batchId'] }, { status: 'PLANNED', qcStatus: 'PENDING', producedQty: 0, passedQty: 0, rejectedQty: 0, materialCost: 0 }),
  batchMaterial: lineTable(db.mats, 'bm'),
  finishedMovement: {
    create: async ({ data }) => { const r = { id: ids.fm++, createdAt: new Date(), ...data }; db.fmoves.push(r); return r; },
    findMany: async ({ where }) => db.fmoves.filter((m) => inWhere(m, where)),
    groupBy: async ({ where }) => { const g = new Map(); for (const m of db.fmoves.filter((x) => inWhere(x, where))) { const k = `${m.outletId}:${m.productId}`; g.set(k, [...(g.get(k) || []), m]); } return [...g].map(([, rows]) => ({ outletId: rows[0].outletId, productId: rows[0].productId, _sum: { qty: sum(rows) } })); },
  },
  distribution: doc(db.dists, 'd', { lines: [db.dl, 'distributionId'] }, { status: 'DISPATCHED' }),
  distributionLine: lineTable(db.dl, 'dl'),
});
prisma.stockMovement.findMany = async ({ where, take = 1000 } = {}) => db.moves.filter((m) => inWhere(m, where)).sort((a, b) => b.id - a.id).slice(0, take);

const secret = 'x'.repeat(32);
const server = createApp(prisma, { express, cors, jwtSecret: secret }).listen(0);
const base = `http://localhost:${server.address().port}`;
const as = (role) => jwt.sign({ sub: db.users.find((u) => u.role === role).id }, secret);
const call = async (role, method, url, body) => {
  const res = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${as(role)}` }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, body: await res.json().catch(() => null) };
};
const status = async (...a) => (await call(...a)).status;
const rawStock = async (outletId, ingredientId) => (await call('ADMIN', 'GET', `/api/stock/overview?outletId=${outletId}`)).body.rows.find((r) => r.ingredientId === ingredientId).onHand;
const finished = async (outletId, productId) => (await call('ADMIN', 'GET', '/api/kitchen/finished-stock')).body.rows.find((r) => r.productId === productId)?.perOutlet[outletId] ?? 0;

try {
  // ---- who may do what ----
  assert.equal(await status('CASHIER', 'GET', '/api/kitchen/batches'), 403);
  assert.equal(await status('CASHIER', 'POST', '/api/kitchen/requirements', {}), 403);
  assert.equal(await status('KITCHEN_STAFF', 'POST', '/api/kitchen/batches/1/qc', {}), 403); // the kitchen makes it, someone else checks it
  assert.equal(await status('ACCOUNTANT', 'GET', '/api/kitchen/batches'), 200); // costing is readable
  assert.equal(await status('ACCOUNTANT', 'POST', '/api/kitchen/batches', { productId: 1, plannedQty: 1 }), 403);

  // ---- outlet requirements ----
  const needRow = { outletId: 2, requiredDate: '2026-12-20', lines: [{ productId: 1, qty: 30 }, { productId: 1, qty: 20 }] };
  assert.equal(await status('KITCHEN_STAFF', 'POST', '/api/kitchen/requirements', { ...needRow, lines: [] }), 400);
  assert.equal(await status('KITCHEN_STAFF', 'POST', '/api/kitchen/requirements', { ...needRow, requiredDate: '' }), 400);
  assert.equal(await status('KITCHEN_STAFF', 'POST', '/api/kitchen/requirements', { ...needRow, outletId: 3 }), 400);
  const rq = await call('KITCHEN_STAFF', 'POST', '/api/kitchen/requirements', needRow);
  assert.equal(rq.status, 201); assert.equal(rq.body.number, 'REQ-0001'); assert.equal(rq.body.lines[0].qty, 50); assert.equal(rq.body.lines.length, 1);
  assert.equal((await call('MANAGER', 'GET', '/api/kitchen/plan')).body[0].toProduce, 50);

  // ---- production ----
  assert.equal(await status('MANAGER', 'POST', '/api/kitchen/batches', { productId: 2, plannedQty: 5 }), 400); // no recipe
  assert.equal(await status('MANAGER', 'POST', '/api/kitchen/batches', { productId: 1, plannedQty: 0 }), 400);
  const b = await call('KITCHEN_STAFF', 'POST', '/api/kitchen/batches', { productId: 1, plannedQty: 50 });
  assert.equal(b.status, 201); assert.match(b.body.batchNo, /^B-\d{6}-001$/); assert.equal(b.body.outletId, 1);
  assert.deepEqual(b.body.needs.map((m) => [m.ingredientId, m.qty]), [[1, 25000], [2, 10000]], 'recipe quantities, with yield');
  assert.equal((await call('MANAGER', 'GET', '/api/kitchen/plan')).body[0].toProduce, 0, 'a planned batch covers the need');
  // not enough raw material yet
  assert.equal((await call('KITCHEN_STAFF', 'POST', `/api/kitchen/batches/${b.body.id}/complete`, { producedQty: 50 })).status, 400);
  await call('MANAGER', 'POST', '/api/stock/adjustments', { outletId: 1, ingredientId: 1, mode: 'ADD', qty: 30000, reason: 'OPENING' });
  await call('MANAGER', 'POST', '/api/stock/adjustments', { outletId: 1, ingredientId: 2, mode: 'ADD', qty: 10000, reason: 'OPENING' });
  assert.equal(await status('KITCHEN_STAFF', 'POST', `/api/kitchen/batches/${b.body.id}/complete`, { producedQty: 0 }), 400);
  const done = await call('KITCHEN_STAFF', 'POST', `/api/kitchen/batches/${b.body.id}/complete`, { producedQty: 48 });
  assert.equal(done.status, 200); assert.equal(done.body.status, 'COMPLETED'); assert.equal(done.body.qcStatus, 'PENDING');
  // 48 x 500 = 24000 g flour at 0.001 = 24 ; 48 x 100/0.5 = 9600 ml milk at 0.0015 = 14.4
  assert.equal(done.body.materialCost, 38.4);
  assert.equal(await rawStock(1, 1), 6000); assert.equal(await rawStock(1, 2), 400);
  assert.equal(await finished(1, 1), 0, 'nothing is released before the quality check');
  assert.equal(await status('KITCHEN_STAFF', 'POST', `/api/kitchen/batches/${b.body.id}/complete`, { producedQty: 48 }), 400); // once only
  assert.equal(await status('KITCHEN_STAFF', 'POST', `/api/kitchen/batches/${b.body.id}/cancel`), 400);

  // ---- quality control ----
  const qc = (body) => call('INVENTORY_MANAGER', 'POST', `/api/kitchen/batches/${b.body.id}/qc`, body);
  assert.equal((await qc({ passedQty: 40, rejectedQty: 5 })).status, 400); // must add up to 48
  assert.equal((await qc({ passedQty: 45, rejectedQty: 3 })).status, 400); // a reason for rejects
  const checked = await qc({ passedQty: 45, rejectedQty: 3, note: 'Burnt' });
  assert.equal(checked.status, 200); assert.equal(checked.body.qcStatus, 'PARTIAL'); assert.equal(checked.body.costPerUnit, 0.85333);
  assert.equal(await finished(1, 1), 45);
  assert.equal((await qc({ passedQty: 45, rejectedQty: 3, note: 'x' })).status, 400); // once only

  // ---- distribution ----
  const send = (body) => call('KITCHEN_STAFF', 'POST', '/api/kitchen/distributions', body);
  assert.equal((await send({ toOutletId: 1, lines: [{ productId: 1, qty: 1 }] })).status, 400); // same outlet
  assert.equal((await send({ toOutletId: 2, lines: [{ productId: 1, qty: 100 }] })).status, 400); // only 45
  assert.equal((await send({ toOutletId: 2, requirementId: rq.body.id, lines: [{ productId: 1, qty: 60 }] })).status, 400);
  const d1 = await send({ toOutletId: 2, requirementId: rq.body.id, lines: [{ productId: 1, qty: 30 }] });
  assert.equal(d1.status, 201); assert.equal(d1.body.number, 'DST-0001'); assert.equal(d1.body.status, 'DISPATCHED');
  assert.equal(await finished(1, 1), 15); assert.equal(await finished(2, 1), 0, 'not at the outlet until it is received');
  assert.equal((await call('MANAGER', 'GET', '/api/kitchen/requirements')).body[0].status, 'PARTIAL');
  assert.equal(await status('MANAGER', 'POST', `/api/kitchen/requirements/${rq.body.id}/cancel`), 400);
  assert.equal((await call('MANAGER', 'POST', `/api/kitchen/distributions/${d1.body.id}/receive`)).body.status, 'RECEIVED');
  assert.equal(await finished(2, 1), 30);
  assert.equal(await status('MANAGER', 'POST', `/api/kitchen/distributions/${d1.body.id}/receive`), 400);
  assert.equal((await send({ toOutletId: 2, requirementId: rq.body.id, lines: [{ productId: 1, qty: 15 }] })).status, 201);
  assert.equal((await call('MANAGER', 'GET', '/api/kitchen/requirements')).body[0].status, 'PARTIAL', '45 of 50 sent');

  // ---- local preparation ----
  assert.equal(await status('CASHIER', 'POST', '/api/kitchen/local-batches', { outletId: 2, productId: 1, plannedQty: 2 }), 403);
  const lb = await call('KITCHEN_STAFF', 'POST', '/api/kitchen/local-batches', { outletId: 2, productId: 1, plannedQty: 2 });
  assert.equal(lb.status, 201); assert.equal(lb.body.kind, 'LOCAL'); assert.equal(lb.body.outletId, 2);
  assert.equal((await call('KITCHEN_STAFF', 'POST', `/api/kitchen/batches/${lb.body.id}/complete`, { producedQty: 2 })).status, 400); // the branch has no flour
  await call('MANAGER', 'POST', '/api/stock/adjustments', { outletId: 2, ingredientId: 1, mode: 'ADD', qty: 2000, reason: 'OPENING' });
  await call('MANAGER', 'POST', '/api/stock/adjustments', { outletId: 2, ingredientId: 2, mode: 'ADD', qty: 1000, reason: 'OPENING' });
  const ldone = await call('KITCHEN_STAFF', 'POST', `/api/kitchen/batches/${lb.body.id}/complete`, { producedQty: 2, materials: [{ ingredientId: 1, qty: 1100 }, { ingredientId: 2, qty: 400 }] });
  assert.equal(ldone.status, 200); assert.equal(ldone.body.qcStatus, 'PASSED', 'local batches need no quality check');
  assert.equal(ldone.body.materialCost, 1.7); // actual materials typed in: 1.1 + 0.6
  assert.equal(await finished(2, 1), 32); assert.equal(await rawStock(2, 1), 900);

  // ---- reports ----
  const cons = (await call('ACCOUNTANT', 'GET', '/api/kitchen/consumption')).body;
  assert.equal(cons.rows.length, 4); assert.equal(cons.totalCost, 40.1);
  assert.equal((await call('MANAGER', 'GET', '/api/kitchen/batches?kind=LOCAL')).body.length, 1);
  assert.equal((await call('MANAGER', 'GET', '/api/kitchen/batches?qc=PENDING')).body.length, 0);
  const cancelled = await call('MANAGER', 'POST', '/api/kitchen/batches', { productId: 1, plannedQty: 3 });
  assert.equal(await status('MANAGER', 'POST', `/api/kitchen/batches/${cancelled.body.id}/cancel`), 200);
  assert.equal(db.audit.filter((a) => /^(BATCH|DISTRIBUTION|KITCHEN)/.test(a.action)).length >= 8, true);
  console.log('kitchen flow: all checks passed');
} finally {
  server.close();
}
