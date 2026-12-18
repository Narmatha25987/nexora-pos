// Inventory through the real routes, with a stand-in database. Run: npm run test:inventory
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
  moves: [], transfers: [], tlines: [], counts: [], clines: [], audit: [],
};
const sum = (rows) => rows.reduce((s, r) => s + Number(r.qty), 0);
const inWhere = (r, where = {}) => Object.entries(where).every(([k, v]) => {
  if (v && typeof v === 'object' && 'in' in v) return v.in.includes(r[k]);
  if (v && typeof v === 'object' && 'not' in v) return r[k] != null;
  return r[k] === v;
});
const find = (rows, where) => rows.find((r) => inWhere(r, where)) || null;
let ids = { m: 1, t: 1, tl: 1, c: 1, cl: 1 };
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

try {
  // ---- who may do what ----
  assert.equal(await status('CASHIER', 'GET', '/api/stock/overview'), 403);
  assert.equal(await status('MANAGER', 'GET', '/api/stock/overview'), 200);
  assert.equal(await status('CASHIER', 'POST', '/api/stock/adjustments', { outletId: 1, ingredientId: 1, qty: 5 }), 403);
  assert.equal(await status('KITCHEN_STAFF', 'POST', '/api/stock/adjustments', { outletId: 1, ingredientId: 1, qty: 5 }), 403); // may record wastage, not adjust
  assert.equal(await status('KITCHEN_STAFF', 'POST', '/api/stock/transfers', {}), 403);

  // ---- opening stock, adjustments ----
  const open = await call('MANAGER', 'POST', '/api/stock/adjustments', { outletId: 1, ingredientId: 1, mode: 'ADD', qty: 2000, reason: 'OPENING' });
  assert.equal(open.status, 201); assert.equal(open.body.qty, 2000);
  assert.equal(await stockOf(1, 1), 2000);
  assert.equal(await status('MANAGER', 'POST', '/api/stock/adjustments', { outletId: 1, ingredientId: 1, mode: 'ADD', qty: 0 }), 400);
  assert.equal(await status('MANAGER', 'POST', '/api/stock/adjustments', { outletId: 1, ingredientId: 1, mode: 'ADD', qty: -3 }), 400);
  assert.equal(await status('MANAGER', 'POST', '/api/stock/adjustments', { outletId: 3, ingredientId: 1, mode: 'ADD', qty: 3 }), 400); // outlet is off
  assert.equal(await status('MANAGER', 'POST', '/api/stock/adjustments', { outletId: 1, ingredientId: 99, mode: 'ADD', qty: 3 }), 400);
  assert.equal(await status('MANAGER', 'POST', '/api/stock/adjustments', { outletId: 1, ingredientId: 1, mode: 'ADD', qty: 3, reason: 'WHY' }), 400);
  assert.equal(await status('MANAGER', 'POST', '/api/stock/adjustments', { outletId: 1, ingredientId: 1, mode: 'REMOVE', qty: 5000, reason: 'LOST' }), 400); // never below zero
  assert.equal((await call('MANAGER', 'POST', '/api/stock/adjustments', { outletId: 1, ingredientId: 1, mode: 'SET', qty: 1800, reason: 'CORRECTION' })).body.qty, -200);
  assert.equal(await stockOf(1, 1), 1800);
  assert.equal(await status('MANAGER', 'POST', '/api/stock/adjustments', { outletId: 1, ingredientId: 1, mode: 'SET', qty: 1800 }), 400); // nothing to change

  // ---- wastage ----
  assert.equal(await status('KITCHEN_STAFF', 'POST', '/api/stock/wastage', { outletId: 1, ingredientId: 1, qty: 100, reason: 'SPILLED' }), 201);
  assert.equal(await status('KITCHEN_STAFF', 'POST', '/api/stock/wastage', { outletId: 1, ingredientId: 1, qty: 100 }), 400);
  assert.equal(await status('KITCHEN_STAFF', 'POST', '/api/stock/wastage', { outletId: 1, ingredientId: 1, qty: 99999, reason: 'SPILLED' }), 400);
  assert.equal(await stockOf(1, 1), 1700);
  const waste = (await call('MANAGER', 'GET', '/api/stock/movements?type=WASTAGE')).body;
  assert.equal(waste.length, 1); assert.equal(waste[0].qty, -100); assert.equal(waste[0].unit, 'g');

  // ---- low stock ----
  const o = (await call('MANAGER', 'GET', '/api/stock/overview?outletId=1')).body;
  assert.equal(o.rows.find((r) => r.ingredientId === 1).status, 'OK');
  assert.equal(o.rows.find((r) => r.ingredientId === 2).status, 'OUT');
  assert.equal(o.totals.out, 1);
  await call('MANAGER', 'POST', '/api/stock/wastage', { outletId: 1, ingredientId: 1, qty: 1300, reason: 'EXPIRED' });
  assert.equal((await call('MANAGER', 'GET', '/api/stock/overview?outletId=1')).body.rows[0].status, 'LOW'); // 400 <= 500
  await call('MANAGER', 'POST', '/api/stock/adjustments', { outletId: 1, ingredientId: 1, mode: 'ADD', qty: 1300, reason: 'FOUND' });

  // ---- transfers ----
  assert.equal(await status('MANAGER', 'POST', '/api/stock/transfers', { fromOutletId: 1, toOutletId: 1, lines: [{ ingredientId: 1, qty: 1 }] }), 400);
  assert.equal(await status('MANAGER', 'POST', '/api/stock/transfers', { fromOutletId: 1, toOutletId: 2, lines: [] }), 400);
  assert.equal(await status('MANAGER', 'POST', '/api/stock/transfers', { fromOutletId: 1, toOutletId: 3, lines: [{ ingredientId: 1, qty: 1 }] }), 400);
  assert.equal(await status('MANAGER', 'POST', '/api/stock/transfers', { fromOutletId: 1, toOutletId: 2, lines: [{ ingredientId: 1, qty: 5000 }] }), 400);
  assert.equal(await stockOf(2, 1), 0, 'a refused transfer changes nothing');
  const tr = await call('MANAGER', 'POST', '/api/stock/transfers', { fromOutletId: 1, toOutletId: 2, lines: [{ ingredientId: 1, qty: 300 }, { ingredientId: 1, qty: 200 }] });
  assert.equal(tr.status, 201); assert.equal(tr.body.number, 'TR-0001'); assert.equal(tr.body.lines[0].qty, 500); // repeated lines are merged
  assert.equal(await stockOf(1, 1), 1200); assert.equal(await stockOf(2, 1), 500);
  assert.equal(db.moves.filter((m) => m.refType === 'TRANSFER').length, 2);
  assert.equal((await call('MANAGER', 'GET', '/api/stock/transfers')).body.length, 1);
  const total = (await call('MANAGER', 'GET', '/api/stock/overview?outletId=all')).body.rows.find((r) => r.ingredientId === 1).onHand;
  assert.equal(total, 1700, 'transfers never change the total');
  const by = (await call('MANAGER', 'GET', '/api/stock/by-outlet')).body;
  assert.deepEqual(by.outlets.map((x) => x.name), ['Main', 'Branch']); // switched-off outlets are left out
  assert.equal(by.rows[0].perOutlet[2], 500);

  // ---- stock count ----
  const c = await call('MANAGER', 'POST', '/api/stock/counts', { outletId: 1 });
  assert.equal(c.status, 201); assert.equal(c.body.lines.length, 2);
  assert.equal(await status('MANAGER', 'POST', '/api/stock/counts', { outletId: 1 }), 400); // one open count per outlet
  assert.equal(await status('MANAGER', 'POST', `/api/stock/counts/${c.body.id}/post`), 400); // nothing counted yet
  const saved = await call('MANAGER', 'PUT', `/api/stock/counts/${c.body.id}`, { lines: [{ ingredientId: 1, countedQty: 1150 }, { ingredientId: 2, countedQty: '' }] });
  assert.equal(saved.body.lines.find((l) => l.ingredientId === 1).countedQty, 1150);
  assert.equal(saved.body.lines.find((l) => l.ingredientId === 2).countedQty, null);
  assert.equal(await status('MANAGER', 'PUT', `/api/stock/counts/${c.body.id}`, { lines: [{ ingredientId: 1, countedQty: -1 }] }), 400);
  assert.equal(await stockOf(1, 1), 1200, 'saving a draft does not move stock');
  // stock moves while counting; the difference is worked out against the stock at posting time
  await call('MANAGER', 'POST', '/api/stock/wastage', { outletId: 1, ingredientId: 1, qty: 50, reason: 'SPILLED' });
  const posted = await call('MANAGER', 'POST', `/api/stock/counts/${c.body.id}/post`);
  assert.equal(posted.status, 200); assert.equal(posted.body.status, 'POSTED'); assert.equal(posted.body.changed, 0);
  assert.equal(await stockOf(1, 1), 1150);
  assert.equal(await stockOf(1, 2), 0, 'an uncounted row is left alone');
  assert.equal(await status('MANAGER', 'POST', `/api/stock/counts/${c.body.id}/post`), 400); // not twice
  assert.equal(await status('MANAGER', 'PUT', `/api/stock/counts/${c.body.id}`, { lines: [] }), 400);
  const c2 = await call('MANAGER', 'POST', '/api/stock/counts', { outletId: 1 });
  await call('MANAGER', 'PUT', `/api/stock/counts/${c2.body.id}`, { lines: [{ ingredientId: 1, countedQty: 1000 }, { ingredientId: 2, countedQty: 4000 }] });
  const p2 = await call('MANAGER', 'POST', `/api/stock/counts/${c2.body.id}/post`);
  assert.equal(p2.body.changed, 2);
  assert.equal(await stockOf(1, 1), 1000); assert.equal(await stockOf(1, 2), 4000);
  assert.equal(db.moves.filter((m) => m.type === 'COUNT').length, 2);
  assert.equal((await call('MANAGER', 'GET', '/api/stock/counts')).body.length, 2);

  // ---- valuation ----
  const v = (await call('MANAGER', 'GET', '/api/stock/valuation?outletId=all')).body;
  // flour 1000 + 500 at 0.001 = 1.5 ; milk 4000 at 0.0015 = 6
  assert.equal(v.total, 7.5); assert.equal(v.byCategory.Dairy, 6);
  assert.equal((await call('MANAGER', 'GET', '/api/stock/valuation?outletId=2')).body.total, 0.5);
  assert.equal(db.audit.filter((a) => a.action.startsWith('STOCK_')).length > 5, true);
  console.log('inventory flow: all checks passed');
} finally {
  server.close();
}
