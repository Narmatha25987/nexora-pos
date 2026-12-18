// Purchase through the real routes, with a stand-in database. Run: npm run test:purchase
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
    { id: 1, sku: 'FL', name: 'Flour', unit: 'g', costPerUnit: 0.001, category: 'Dry', purchaseUnit: 'kg', factor: 1000, reorderLevel: 500, isActive: true },
    { id: 2, sku: 'MK', name: 'Milk', unit: 'ml', costPerUnit: 0.0015, category: 'Dairy', purchaseUnit: 'l', factor: 1000, reorderLevel: 0, isActive: true },
  ],
  suppliers: [{ id: 1, code: 'S1', name: 'Al Noor', paymentTermsDays: 30, isActive: true }, { id: 2, code: 'S2', name: 'Off', paymentTermsDays: 0, isActive: false }],
  prs: [], prl: [], pos: [], pol: [], grns: [], grl: [], invs: [], pays: [], rets: [], retl: [],
  moves: [], transfers: [], tlines: [], counts: [], clines: [], audit: [],
};
const sum = (rows) => rows.reduce((s, r) => s + Number(r.qty), 0);
const inWhere = (r, where = {}) => Object.entries(where).every(([k, v]) => {
  if (v && typeof v === 'object' && 'in' in v) return v.in.includes(r[k]);
  if (v && typeof v === 'object' && 'not' in v) return r[k] != null;
  return r[k] === v;
});
const find = (rows, where) => rows.find((r) => inWhere(r, where)) || null;
let ids = { pr: 1, prl: 1, po: 1, pol: 1, g: 1, gl: 1, inv: 1, pay: 1, ret: 1, retl: 1, m: 1, t: 1, tl: 1, c: 1, cl: 1 };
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


const doc = (rows, key, children = {}, defaults = {}) => {
  const idk = key;
  return {
    create: async ({ data }) => { const r = { id: ids[idk]++, createdAt: new Date(), ...defaults, ...data }; rows.push(r); return r; },
    update: async ({ where, data }) => Object.assign(find(rows, where), data),
    findFirst: async ({ where }) => find(rows, where),
    findUnique: async ({ where, include }) => { const r = find(rows, where); if (!r) return null; return include ? { ...r, ...Object.fromEntries(Object.entries(children).map(([n, [list, fk]]) => [n, list.filter((c) => c[fk] === r.id)])) } : r; },
    findMany: async ({ where = {}, include } = {}) => rows.filter((r) => inWhere(r, where)).map((r) => (include ? { ...r, ...Object.fromEntries(Object.entries(children).map(([n, [list, fk]]) => [n, list.filter((c) => c[fk] === r.id)])) } : r)).reverse(),
  };
};
const lineTable = (rows, key, defaults = {}) => ({
  create: async ({ data }) => { const r = { id: ids[key]++, ...defaults, ...data }; rows.push(r); return r; },
  update: async ({ where, data }) => Object.assign(find(rows, where), data),
});
Object.assign(prisma, {
  supplier: { findMany: async () => db.suppliers, findUnique: async ({ where }) => find(db.suppliers, where) },
  purchaseRequest: doc(db.prs, 'pr', { lines: [db.prl, 'requestId'] }, { status: 'PENDING' }),
  purchaseRequestLine: lineTable(db.prl, 'prl'),
  purchaseOrder: doc(db.pos, 'po', { lines: [db.pol, 'orderId'] }, { status: 'DRAFT' }),
  purchaseOrderLine: lineTable(db.pol, 'pol', { receivedQty: 0 }),
  grn: doc(db.grns, 'g', { lines: [db.grl, 'grnId'] }),
  grnLine: lineTable(db.grl, 'gl'),
  supplierInvoice: { ...doc(db.invs, 'inv', { payments: [db.pays, 'invoiceId'] }, { paidAmount: 0, status: 'UNPAID' }) },
  supplierPayment: lineTable(db.pays, 'pay'),
  purchaseReturn: doc(db.rets, 'ret', { lines: [db.retl, 'returnId'] }),
  purchaseReturnLine: lineTable(db.retl, 'retl'),
});
prisma.ingredient.update = async ({ where, data }) => Object.assign(find(db.ingredients, where), data);

const secret = 'x'.repeat(32);
const server = createApp(prisma, { express, cors, jwtSecret: secret }).listen(0);
const base = `http://localhost:${server.address().port}`;
const as = (role) => jwt.sign({ sub: db.users.find((u) => u.role === role).id }, secret);
const call = async (role, method, url, body) => {
  const res = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${as(role)}` }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, body: await res.json().catch(() => null) };
};
const status = async (...a) => (await call(...a)).status;
const stockOf = async (outletId, ingredientId) => (await call('ADMIN', 'GET', `/api/stock/overview?outletId=${outletId}`)).body.rows.find((r) => r.ingredientId === ingredientId).onHand;
const cost = (id) => db.ingredients.find((i) => i.id === id).costPerUnit;

try {
  // ---- who may do what ----
  assert.equal(await status('CASHIER', 'GET', '/api/purchase/orders'), 403);
  assert.equal(await status('CASHIER', 'POST', '/api/purchase/requests', { lines: [{ ingredientId: 1, qty: 1 }] }), 403);
  assert.equal(await status('KITCHEN_STAFF', 'POST', '/api/purchase/requests', { lines: [{ ingredientId: 1, qty: 5000 }] }), 201); // kitchens may ask
  assert.equal(await status('KITCHEN_STAFF', 'POST', '/api/purchase/requests/1/approve'), 403);
  assert.equal(await status('INVENTORY_MANAGER', 'POST', '/api/purchase/orders/1/approve'), 403); // managers approve
  assert.equal(await status('ACCOUNTANT', 'POST', '/api/purchase/grns', {}), 403);

  // ---- request -> approval -> order ----
  assert.equal(await status('MANAGER', 'POST', '/api/purchase/requests', { lines: [] }), 400);
  assert.equal(await status('MANAGER', 'POST', '/api/purchase/requests', { lines: [{ ingredientId: 1, qty: 0 }] }), 400);
  assert.equal(await status('MANAGER', 'POST', '/api/purchase/requests', { lines: [{ ingredientId: 99, qty: 1 }] }), 400);
  const pr = (await call('MANAGER', 'GET', '/api/purchase/requests')).body[0];
  assert.equal(pr.number, 'PR-0001'); assert.equal(pr.status, 'PENDING');
  assert.equal(await status('MANAGER', 'POST', '/api/purchase/orders', { supplierId: 1, requestId: pr.id, lines: [{ ingredientId: 1, qty: 5000, unitCost: 0.002 }] }), 400); // not approved yet
  assert.equal(await status('MANAGER', 'POST', `/api/purchase/requests/${pr.id}/approve`), 200);
  assert.equal(await status('MANAGER', 'POST', `/api/purchase/requests/${pr.id}/reject`), 400); // already decided
  const bad = { requestId: pr.id, lines: [{ ingredientId: 1, qty: 5000, unitCost: 0.002 }] };
  assert.equal(await status('MANAGER', 'POST', '/api/purchase/orders', { ...bad, supplierId: 2 }), 400); // supplier switched off
  assert.equal(await status('MANAGER', 'POST', '/api/purchase/orders', { ...bad, supplierId: 1, lines: [{ ingredientId: 1, qty: 5000 }] }), 400); // cost needed
  const po = await call('INVENTORY_MANAGER', 'POST', '/api/purchase/orders', { ...bad, supplierId: 1, lines: [{ ingredientId: 1, qty: 3000, unitCost: 0.002 }, { ingredientId: 2, qty: 2000, unitCost: 0.002 }] });
  assert.equal(po.status, 201); assert.equal(po.body.number, 'PO-0001'); assert.equal(po.body.status, 'DRAFT'); assert.equal(po.body.total, 10); assert.equal(po.body.outletId, 1);
  assert.equal(db.prs[0].status, 'ORDERED');
  assert.equal(await status('MANAGER', 'POST', '/api/purchase/orders', { ...bad, supplierId: 1 }), 400); // request already ordered

  // ---- receiving ----
  const grn = (body) => call('INVENTORY_MANAGER', 'POST', '/api/purchase/grns', body);
  assert.equal((await grn({ orderId: po.body.id, lines: [{ ingredientId: 1, qty: 1000, unitCost: 0.002 }] })).status, 400); // a draft order cannot be received
  assert.equal(await status('MANAGER', 'POST', `/api/purchase/orders/${po.body.id}/approve`), 200);
  assert.equal(await status('MANAGER', 'POST', `/api/purchase/orders/${po.body.id}/approve`), 400);
  assert.equal((await grn({ orderId: po.body.id, lines: [{ ingredientId: 1, qty: 4000, unitCost: 0.002 }] })).status, 400); // more than ordered
  assert.equal((await grn({ orderId: po.body.id, lines: [{ ingredientId: 9, qty: 1, unitCost: 0.002 }] })).status, 400);
  assert.equal(await stockOf(1, 1), 0, 'a refused delivery changes nothing');
  // there is already 1000 g of flour in stock at cost 0.001
  await call('MANAGER', 'POST', '/api/stock/adjustments', { outletId: 1, ingredientId: 1, mode: 'ADD', qty: 1000, reason: 'OPENING' });
  const g1 = await grn({ orderId: po.body.id, deliveryNo: 'D-77', lines: [{ ingredientId: 1, qty: 1000, unitCost: 0.002, batchNo: 'B1', expiryDate: '2027-01-10' }] });
  assert.equal(g1.status, 201); assert.equal(g1.body.number, 'GRN-0001'); assert.equal(g1.body.total, 2);
  assert.equal(await stockOf(1, 1), 2000);
  assert.equal(cost(1), 0.0015, 'weighted average of 1000 g at 0.001 and 1000 g at 0.002');
  assert.equal(db.pos[0].status, 'PARTIAL'); assert.equal(db.pol[0].receivedQty, 1000);
  const batch = db.moves.find((m) => m.type === 'PURCHASE'); assert.equal(batch.batchNo, 'B1'); assert.equal(batch.refType, 'GRN');
  assert.equal((await call('MANAGER', 'GET', '/api/stock/expiry?days=365')).body.length, 1);
  assert.equal((await grn({ orderId: po.body.id, lines: [{ ingredientId: 1, qty: 2500, unitCost: 0.002 }] })).status, 400); // only 2000 still to come
  const g2 = await grn({ orderId: po.body.id, lines: [{ ingredientId: 1, qty: 2000, unitCost: 0.002 }, { ingredientId: 2, qty: 2000, unitCost: 0.002 }] });
  assert.equal(g2.status, 201); assert.equal(db.pos[0].status, 'RECEIVED');
  assert.equal(await stockOf(1, 2), 2000);
  assert.equal((await grn({ orderId: po.body.id, lines: [{ ingredientId: 1, qty: 1, unitCost: 0.002 }] })).status, 400); // complete
  assert.equal(await status('MANAGER', 'POST', `/api/purchase/orders/${po.body.id}/cancel`), 400); // goods already received
  // a delivery with no order
  const g3 = await grn({ supplierId: 1, outletId: 2, lines: [{ ingredientId: 2, qty: 500, unitCost: 0.001 }] });
  assert.equal(g3.status, 201); assert.equal(await stockOf(2, 2), 500);
  assert.equal((await grn({ outletId: 2, lines: [{ ingredientId: 2, qty: 500, unitCost: 0.001 }] })).status, 400); // supplier needed

  // ---- cancel ----
  const po2 = await call('MANAGER', 'POST', '/api/purchase/orders', { supplierId: 1, outletId: 2, lines: [{ ingredientId: 1, qty: 10, unitCost: 0.002 }] });
  assert.equal(await status('MANAGER', 'POST', `/api/purchase/orders/${po2.body.id}/cancel`), 200);
  assert.equal(await status('MANAGER', 'POST', `/api/purchase/orders/${po2.body.id}/cancel`), 400);

  // ---- supplier invoices ----
  const inv = { supplierId: 1, grnId: g1.body.id, invoiceNo: 'A-100', invoiceDate: '2026-12-01', amount: 2 };
  assert.equal(await status('INVENTORY_MANAGER', 'POST', '/api/purchase/invoices', inv), 403);
  assert.equal(await status('ACCOUNTANT', 'POST', '/api/purchase/invoices', { ...inv, invoiceNo: '' }), 400);
  assert.equal(await status('ACCOUNTANT', 'POST', '/api/purchase/invoices', { ...inv, amount: 0 }), 400);
  assert.equal(await status('ACCOUNTANT', 'POST', '/api/purchase/invoices', { ...inv, supplierId: 2 }), 400);
  const made = await call('ACCOUNTANT', 'POST', '/api/purchase/invoices', inv);
  assert.equal(made.status, 201); assert.equal(made.body.status, 'UNPAID');
  assert.equal(new Date(made.body.dueDate).toISOString().slice(0, 10), '2026-12-31', 'due date = invoice date + payment terms');
  assert.equal(await status('ACCOUNTANT', 'POST', '/api/purchase/invoices', inv), 400); // same number twice
  const list = (await call('ACCOUNTANT', 'GET', '/api/purchase/invoices')).body;
  assert.equal(list.totals.outstanding, 2); assert.equal(list.invoices[0].overdue, false);
  const old = await call('ACCOUNTANT', 'POST', '/api/purchase/invoices', { supplierId: 1, invoiceNo: 'A-OLD', invoiceDate: '2026-01-01', amount: 5 });
  assert.equal((await call('ACCOUNTANT', 'GET', '/api/purchase/invoices')).body.totals.overdue, 5);
  assert.equal(await status('ACCOUNTANT', 'POST', `/api/purchase/invoices/${made.body.id}/pay`, { amount: 0 }), 400);
  assert.equal(await status('ACCOUNTANT', 'POST', `/api/purchase/invoices/${made.body.id}/pay`, { amount: 3 }), 400); // more than owed
  const half = await call('ACCOUNTANT', 'POST', `/api/purchase/invoices/${made.body.id}/pay`, { amount: 0.5, method: 'bank' });
  assert.equal(half.body.status, 'PARTIAL'); assert.equal(half.body.balance, 1.5);
  const full = await call('ACCOUNTANT', 'POST', `/api/purchase/invoices/${made.body.id}/pay`, { amount: 1.5 });
  assert.equal(full.body.status, 'PAID'); assert.equal(full.body.payments.length, 2);
  assert.equal(await status('ACCOUNTANT', 'POST', `/api/purchase/invoices/${made.body.id}/pay`, { amount: 1 }), 400);
  assert.equal((await call('ACCOUNTANT', 'GET', '/api/purchase/invoices?status=PAID')).body.invoices.length, 1);

  // ---- returns ----
  const ret = (body) => call('INVENTORY_MANAGER', 'POST', '/api/purchase/returns', body);
  assert.equal((await ret({ grnId: g1.body.id, lines: [{ ingredientId: 1, qty: 10 }] })).status, 400); // a reason is needed
  assert.equal((await ret({ grnId: g1.body.id, reason: 'Damaged', lines: [{ ingredientId: 2, qty: 10 }] })).status, 400); // not on that delivery
  assert.equal((await ret({ grnId: g1.body.id, reason: 'Damaged', lines: [{ ingredientId: 1, qty: 1500 }] })).status, 400); // only 1000 came
  const before = await stockOf(1, 1);
  const r1 = await ret({ grnId: g1.body.id, reason: 'Damaged', lines: [{ ingredientId: 1, qty: 400 }] });
  assert.equal(r1.status, 201); assert.equal(r1.body.number, 'RET-0001'); assert.equal(r1.body.total, 0.8); // credited at the delivery's price
  assert.equal(await stockOf(1, 1), before - 400);
  assert.equal((await ret({ grnId: g1.body.id, reason: 'Damaged', lines: [{ ingredientId: 1, qty: 700 }] })).status, 400); // 600 left
  assert.equal(await status('INVENTORY_MANAGER', 'POST', '/api/purchase/returns', { supplierId: 1, outletId: 2, reason: 'Wrong item', lines: [{ ingredientId: 1, qty: 50 }] }), 400); // not enough at that outlet
  assert.equal((await call('MANAGER', 'GET', '/api/purchase/returns')).body.length, 1);
  assert.equal(db.audit.filter((a) => /^(PURCHASE|GRN|SUPPLIER)/.test(a.action)).length > 10, true);
  console.log('purchase flow: all checks passed');
} finally {
  server.close();
}
