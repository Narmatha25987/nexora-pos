// Phase 2 masters through the real routes, with a stand-in database (no PostgreSQL needed).
// Run: npm run test:phase2flow
import express from 'express';
import cors from 'cors';
import jwt from 'jsonwebtoken';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { ROLE_KEYS } from '../../shared/permissions.js';

const db = {
  setting: { id: 1, shopName: 'Shop', currencyCode: 'OMR', decimals: 3, taxName: 'VAT', taxPercent: 5, tableCount: 12 },
  users: ROLE_KEYS.map((role, i) => ({ id: i + 1, username: role.toLowerCase(), name: role, role, isActive: true, outletId: null, createdAt: new Date() })),
  outlets: [{ id: 1, code: 'MAIN', name: 'Shop', address: null, phone: null, isMain: true, isActive: true }],
  categories: [{ id: 1, name: 'Bakery', sortOrder: 1, isActive: true, parentId: null }, { id: 2, name: 'Drinks', sortOrder: 2, isActive: true, parentId: null }],
  products: [{ id: 1, sku: 'A', name: 'Croissant', price: 0.5, isActive: true, categoryId: 1, recipe: [] }, { id: 2, sku: 'B', name: 'Latte', price: 1.2, isActive: true, categoryId: 2, recipe: [] }],
  units: [
    { id: 1, code: 'g', name: 'Gram', kind: 'WEIGHT', factor: 1, isBase: true, isActive: true },
    { id: 2, code: 'kg', name: 'Kilogram', kind: 'WEIGHT', factor: 1000, isBase: false, isActive: true },
    { id: 3, code: 'mg', name: 'Milligram', kind: 'WEIGHT', factor: 0.001, isBase: false, isActive: true },
  ],
  suppliers: [], groups: [], options: [], links: [], orders: [], lines: [], audit: [],
};
const matches = (row, where = {}) => Object.entries(where).every(([k, v]) => {
  if (v === undefined) return true;
  if (k === 'NOT') return [].concat(v).every((n) => !matches(row, n));
  if (v && typeof v === 'object' && 'notIn' in v) return !v.notIn.includes(row[k]);
  if (v && typeof v === 'object' && 'in' in v) return v.in.includes(row[k]);
  return row[k] === v;
});
const table = (rows, { unique = [], defaults = {}, onCreate } = {}) => {
  let next = Math.max(0, ...rows.map((r) => r.id)) + 1;
  const dupeCheck = (data, selfId) => { for (const u of unique) if (rows.some((r) => r.id !== selfId && String(r[u]).toLowerCase() === String(data[u]).toLowerCase())) throw Object.assign(new Error('unique'), { code: 'P2002' }); };
  return {
    findMany: async ({ where } = {}) => rows.filter((r) => matches(r, where)),
    findFirst: async ({ where } = {}) => rows.find((r) => matches(r, where)) || null,
    findUnique: async ({ where }) => rows.find((r) => matches(r, where)) || null,
    count: async ({ where } = {}) => rows.filter((r) => matches(r, where)).length,
    create: async ({ data }) => { dupeCheck(data, 0); const row = { id: next++, ...defaults, ...data }; rows.push(row); onCreate?.(row); return row; },
    update: async ({ where, data }) => { const row = rows.find((r) => matches(r, where)); if (!row) throw Object.assign(new Error('missing'), { code: 'P2025' }); dupeCheck({ ...row, ...data }, row.id); return Object.assign(row, data); },
    updateMany: async ({ where, data }) => { const hit = rows.filter((r) => matches(r, where)); hit.forEach((r) => Object.assign(r, data)); return { count: hit.length }; },
    deleteMany: async ({ where } = {}) => { const keep = rows.filter((r) => !matches(r, where)); const n = rows.length - keep.length; rows.length = 0; rows.push(...keep); return { count: n }; },
    delete: async ({ where }) => { const i = rows.findIndex((r) => matches(r, where)); if (i < 0) throw Object.assign(new Error('missing'), { code: 'P2025' }); return rows.splice(i, 1)[0]; },
    createMany: async ({ data }) => { rows.push(...data); return { count: data.length }; },
    aggregate: async () => ({ _max: { sortOrder: Math.max(0, ...rows.map((r) => r.sortOrder || 0)) } }),
  };
};
const groupTable = table(db.groups, { defaults: { required: false, multiple: true, maxSelect: 0, isActive: true }, unique: ['name'] });
const optionTable = table(db.options, { defaults: { isActive: true } });
const withParts = (g) => g && { ...g, options: db.options.filter((o) => o.groupId === g.id).sort((a, b) => a.sortOrder - b.sortOrder), products: db.links.filter((l) => l.groupId === g.id) };
const prisma = {
  user: { findUnique: async ({ where }) => db.users.find((u) => (where.id ? u.id === where.id : u.username === where.username)) || null, findMany: async () => db.users, update: async ({ where, data }) => Object.assign(db.users.find((u) => u.id === where.id), data), create: async ({ data }) => { const u = { id: db.users.length + 1, isActive: true, createdAt: new Date(), ...data }; db.users.push(u); return u; } },
  rolePermission: { findUnique: async () => null, findMany: async () => [] },
  auditLog: { create: async ({ data }) => { db.audit.push(data); return data; } },
  setting: { findUnique: async () => db.setting },
  customer: { findUnique: async () => null },
  promotion: { findMany: async () => [] },
  product: { ...table(db.products), findMany: async ({ where } = {}) => db.products.filter((p) => matches(p, where) && (!where?.id?.in || where.id.in.includes(p.id))).map((p) => ({ ...p, category: db.categories.find((c) => c.id === p.categoryId), recipe: [] })) },
  category: {
    ...table(db.categories, { unique: ['name'], defaults: { isActive: true, parentId: null } }),
    findMany: async () => db.categories.map((c) => ({ ...c, products: db.products.filter((p) => p.categoryId === c.id), _count: { products: db.products.filter((p) => p.categoryId === c.id).length } })),
  },
  outlet: {
    ...table(db.outlets, { unique: ['code'], defaults: { isMain: false, isActive: true } }),
    findMany: async () => db.outlets.map((o) => ({ ...o, _count: { orders: db.orders.filter((x) => x.outletId === o.id).length, users: db.users.filter((u) => u.outletId === o.id).length } })),
  },
  unit: table(db.units, { unique: ['code'] }),
  supplier: table(db.suppliers, { unique: ['code'], defaults: { isActive: true, paymentTermsDays: 0 } }),
  modifierGroup: {
    ...groupTable,
    findMany: async () => db.groups.map(withParts),
    findUnique: async ({ where }) => withParts(db.groups.find((g) => matches(g, where))),
  },
  modifierOption: optionTable,
  productModifierGroup: table(db.links),
  order: {
    create: async ({ data }) => { const { lines, ...rest } = data; const id = db.orders.length + 1; const o = { id, createdAt: new Date(), paymentMethod: null, pointsRedeemed: 0, pointsDiscount: 0, pointsEarned: 0, ...rest }; db.orders.push(o); return { ...o, lines: lines.create.map((l, i) => ({ id: i + 1, orderId: id, isFree: false, ...l })) }; },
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

try {
  // ---- who may do what ----
  assert.equal(await status('CASHIER', 'GET', '/api/outlets'), 200);
  assert.equal(await status('MANAGER', 'POST', '/api/outlets', { code: 'X1', name: 'X' }), 403); // outlets: admin only by default
  assert.equal(await status('CASHIER', 'POST', '/api/suppliers', { code: 'S1', name: 'S' }), 403);
  assert.equal(await status('KITCHEN_STAFF', 'POST', '/api/units', { code: 'x', name: 'x' }), 403);
  assert.equal(await status('MANAGER', 'POST', '/api/modifier-groups', { name: 'G', options: [{ name: 'o' }] }), 201);

  // ---- outlets ----
  const dxb = await call('ADMIN', 'POST', '/api/outlets', { code: 'dxb-1', name: 'Dubai Mall', phone: '12345' });
  assert.equal(dxb.status, 201); assert.equal(dxb.body.code, 'DXB-1'); assert.equal(dxb.body.isMain, false);
  assert.equal(await status('ADMIN', 'POST', '/api/outlets', { code: 'DXB-1', name: 'Again' }), 400);
  assert.equal(await status('ADMIN', 'PUT', '/api/outlets/1', { code: 'MAIN', name: 'Shop', isMain: false }), 400);   // must keep a main outlet
  assert.equal(await status('ADMIN', 'PUT', '/api/outlets/1', { code: 'MAIN', name: 'Shop', isMain: true, isActive: false }), 400);
  const moved = await call('ADMIN', 'PUT', `/api/outlets/${dxb.body.id}`, { code: 'DXB-1', name: 'Dubai Mall', isMain: true });
  assert.equal(moved.status, 200); assert.equal(moved.body.isMain, true);
  assert.deepEqual((await call('ADMIN', 'GET', '/api/outlets')).body.filter((o) => o.isMain).map((o) => o.code), ['DXB-1']);
  assert.equal(await status('ADMIN', 'PUT', `/api/outlets/${dxb.body.id}`, { code: 'DXB-1', name: 'Dubai Mall', isMain: true, isActive: false }), 400);
  assert.equal((await call('ADMIN', 'PUT', '/api/outlets/1', { code: 'MAIN', name: 'Shop', isActive: false })).body.isActive, false);
  assert.equal(db.audit.filter((a) => a.action.startsWith('OUTLET_')).length >= 3, true);

  // orders get the person's outlet, or the main one
  db.users.find((u) => u.role === 'CASHIER').outletId = null;
  const order = await call('CASHIER', 'POST', '/api/orders', { type: 'TAKEAWAY', lines: [{ productId: 1, qty: 1 }] });
  assert.equal(order.status, 201);
  assert.equal(db.orders[0].outletId, 2, 'main outlet');
  db.users.find((u) => u.role === 'CASHIER').outletId = 1;
  await call('CASHIER', 'POST', '/api/orders', { type: 'TAKEAWAY', lines: [{ productId: 1, qty: 1 }] });
  assert.equal(db.orders[1].outletId, 1, "the cashier's own outlet");

  // a user can be given an outlet
  const staff = db.users.find((u) => u.role === 'KITCHEN_STAFF');
  assert.equal((await call('ADMIN', 'PUT', `/api/users/${staff.id}`, { name: 'K', role: 'KITCHEN_STAFF', isActive: true, outletId: 2 })).body.outletId, 2);
  assert.equal(await status('ADMIN', 'PUT', `/api/users/${staff.id}`, { name: 'K', role: 'KITCHEN_STAFF', isActive: true, outletId: 77 }), 400);

  // ---- units ----
  const units = await call('CASHIER', 'GET', '/api/units');
  assert.equal(units.status, 200); assert.equal(units.body.length, 3);
  assert.equal(await status('ADMIN', 'POST', '/api/units', { code: 'KG', name: 'dup' }), 400);
  assert.equal(await status('ADMIN', 'POST', '/api/units', { code: 'oz', name: 'Ounce', kind: 'WEIGHT', factor: 28.35 }), 201);
  assert.equal(await status('ADMIN', 'POST', '/api/units', { code: 'cup', name: 'Cup', kind: 'VOLUME', factor: 240 }), 400); // no volume base yet
  assert.equal(await status('ADMIN', 'POST', '/api/units', { code: 'bag', name: 'Bag', kind: 'OTHER' }), 201);
  assert.equal(await status('ADMIN', 'PUT', '/api/units/1', { code: 'g', name: 'Gram', kind: 'WEIGHT', factor: 1, isBase: false }), 400); // the base cannot just stop being one
  // making the kilogram the base: every other weight is rescaled so conversions stay true
  assert.equal(await status('ADMIN', 'PUT', '/api/units/2', { code: 'kg', name: 'Kilogram', kind: 'WEIGHT', isBase: true }), 200);
  const after = Object.fromEntries(db.units.map((u) => [u.code, u]));
  assert.equal(after.kg.factor, 1); assert.equal(after.kg.isBase, true);
  assert.equal(after.g.factor, 0.001); assert.equal(after.g.isBase, false);
  assert.equal(after.mg.factor, 0.000001); assert.equal(after.oz.factor, 0.02835);

  // ---- suppliers ----
  const sup = await call('MANAGER', 'POST', '/api/suppliers', { code: 'sup-1', name: 'Al Noor', email: 'a@noor.om', paymentTermsDays: 30 });
  assert.equal(sup.status, 201); assert.equal(sup.body.code, 'SUP-1');
  assert.equal(await status('MANAGER', 'POST', '/api/suppliers', { code: 'SUP-1', name: 'Other' }), 400);
  assert.equal(await status('MANAGER', 'POST', '/api/suppliers', { code: 'SUP-2', name: 'Bad', email: 'nope' }), 400);
  assert.equal((await call('MANAGER', 'PUT', `/api/suppliers/${sup.body.id}`, { code: 'SUP-1', name: 'Al Noor', isActive: false })).body.isActive, false);
  assert.equal(await status('MANAGER', 'PUT', '/api/suppliers/999', { code: 'Z', name: 'Z' }), 400);

  // ---- modifier groups ----
  const created = await call('MANAGER', 'POST', '/api/modifier-groups', { name: 'Extras', options: [{ name: 'Cheese', price: 0.5 }, { name: 'Egg', price: 0.3 }], productIds: [1, 2] });
  assert.equal(created.status, 201); assert.deepEqual(created.body.productIds, [1, 2]); assert.equal(created.body.options.length, 2);
  assert.equal(await status('MANAGER', 'POST', '/api/modifier-groups', { name: 'Bad', options: [{ name: 'x' }], productIds: [99] }), 400);
  assert.equal(await status('MANAGER', 'POST', '/api/modifier-groups', { name: 'Extras', options: [{ name: 'x' }] }), 400); // duplicate name
  const gid = created.body.id;
  const [cheese, egg] = created.body.options;
  const edited = await call('MANAGER', 'PUT', `/api/modifier-groups/${gid}`, { name: 'Extras', options: [{ id: cheese.id, name: 'Extra cheese', price: 0.6 }, { name: 'Bacon', price: 0.9 }], productIds: [2] });
  assert.equal(edited.status, 200);
  assert.deepEqual(edited.body.options.map((o) => [o.name, o.price]), [['Extra cheese', 0.6], ['Bacon', 0.9]]);
  assert.equal(edited.body.options[0].id, cheese.id, 'kept option keeps its id');
  assert.ok(!db.options.some((o) => o.id === egg.id), 'removed option is gone');
  assert.deepEqual(edited.body.productIds, [2]);
  assert.equal((await call('MANAGER', 'DELETE', `/api/modifier-groups/${gid}`)).status, 200);
  assert.equal((await call('MANAGER', 'GET', '/api/modifier-groups')).body.some((g) => g.id === gid), false);

  // ---- categories and subcategories ----
  assert.equal(await status('CASHIER', 'POST', '/api/categories', { name: 'X' }), 403);
  const cakes = await call('MANAGER', 'POST', '/api/categories', { name: 'Cakes', parentId: 1 });
  assert.equal(cakes.status, 201); assert.equal(cakes.body.parentId, 1); assert.equal(cakes.body.path, 'Bakery › Cakes');
  assert.equal(await status('MANAGER', 'POST', '/api/categories', { name: 'Tiny', parentId: cakes.body.id }), 400); // third level
  assert.equal(await status('MANAGER', 'PUT', '/api/categories/1', { name: 'Bakery', parentId: 2 }), 400);          // has a subcategory
  // the old Categories window sends no parentId: the position stays
  assert.equal((await call('MANAGER', 'PUT', `/api/categories/${cakes.body.id}`, { name: 'Cakes', isActive: true })).body.parentId, 1);
  const list = (await call('MANAGER', 'GET', '/api/categories')).body;
  assert.deepEqual(list.map((c) => c.name), ['Bakery', 'Cakes', 'Drinks']);
  assert.equal(list[0].subcategories, 1);

  // the POS menu lists main categories only, with the products of their subcategories
  db.products.push({ id: 3, sku: 'C', name: 'Cheesecake', price: 2, isActive: true, categoryId: cakes.body.id, recipe: [] });
  const menu = (await call('CASHIER', 'GET', '/api/menu')).body;
  assert.deepEqual(menu.categories.map((c) => c.name), ['Bakery', 'Drinks']);
  assert.deepEqual(menu.categories[0].products.map((p) => p.name).sort(), ['Cheesecake', 'Croissant']);

  console.log('ALL OK');
} finally {
  server.close();
}
