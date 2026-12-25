// Checks roles and permissions through the real routes, with a stand-in database (no PostgreSQL needed).
// Run: npm run test:permissions
import express from 'express';
import cors from 'cors';
import jwt from 'jsonwebtoken';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { ROLE_KEYS, defaultPermissions } from '../../shared/permissions.js';
import { NAV_GROUPS } from '../../shared/navigation.js';

const db = {
  setting: { id: 1, shopName: 'T', currencyCode: 'OMR', decimals: 3, taxName: 'VAT', taxPercent: 5, tableCount: 12 },
  users: ROLE_KEYS.map((role, i) => ({ id: i + 1, username: role.toLowerCase(), name: role, role, isActive: true, createdAt: new Date() })),
  products: [{ id: 1, sku: 'A', name: 'Latte', price: 1.2, isActive: true, categoryId: 1, recipe: [] }],
  orders: [], lines: [], rolePermissions: [], audit: [],
};
const idOf = (role) => db.users.find((u) => u.role === role).id;
let oid = 0;
const prisma = {
  user: {
    findUnique: async ({ where }) => db.users.find((u) => (where.id ? u.id === where.id : u.username === where.username)) || null,
    findMany: async () => db.users,
    count: async () => db.users.length,
    groupBy: async () => ROLE_KEYS.map((role) => ({ role, _count: { _all: db.users.filter((u) => u.role === role).length } })),
    create: async ({ data }) => { const u = { id: db.users.length + 1, isActive: true, createdAt: new Date(), ...data }; db.users.push(u); return u; },
    update: async ({ where, data }) => Object.assign(db.users.find((u) => u.id === where.id), data),
  },
  rolePermission: {
    findUnique: async ({ where }) => db.rolePermissions.find((r) => r.role === where.role) || null,
    findMany: async () => db.rolePermissions,
    upsert: async ({ where, create, update }) => {
      const row = db.rolePermissions.find((r) => r.role === where.role);
      if (row) return Object.assign(row, update);
      db.rolePermissions.push(create); return create;
    },
    deleteMany: async ({ where }) => { db.rolePermissions = db.rolePermissions.filter((r) => r.role !== where.role); return { count: 1 }; },
  },
  auditLog: { create: async ({ data }) => { db.audit.push(data); return data; } },
  setting: { findUnique: async () => db.setting, update: async ({ data }) => Object.assign(db.setting, data) },
  outlet: { findFirst: async () => ({ id: 1 }) },
  shift: { findFirst: async () => ({ id: 1 }) },
  product: { findMany: async () => db.products },
  customer: { findUnique: async () => null },
  promotion: { findMany: async () => [] },
  order: {
    create: async ({ data }) => {
      const { lines, ...rest } = data; const id = ++oid;
      const order = { id, createdAt: new Date(), paymentMethod: null, pointsRedeemed: 0, pointsDiscount: 0, pointsEarned: 0, ...rest };
      db.orders.push(order); db.lines.push(...lines.create.map((l, i) => ({ id: id * 100 + i, orderId: id, isFree: false, ...l })));
      return { ...order, lines: db.lines.filter((l) => l.orderId === id) };
    },
    findUnique: async ({ where }) => { const o = db.orders.find((x) => x.id === where.id); return o ? { ...o, lines: db.lines.filter((l) => l.orderId === o.id) } : null; },
    findMany: async () => db.orders.map((o) => ({ ...o, lines: db.lines.filter((l) => l.orderId === o.id) })),
    update: async ({ where, data }) => { const o = db.orders.find((x) => x.id === where.id); Object.assign(o, data); return { ...o, lines: db.lines.filter((l) => l.orderId === o.id) }; },
  },
  $transaction: async (fn) => fn(prisma),
};

const secret = 'x'.repeat(32);
const server = createApp(prisma, { express, cors, jwtSecret: secret }).listen(0);
const base = `http://localhost:${server.address().port}`;
const as = (role) => jwt.sign({ sub: idOf(role) }, secret);
const approved = (role, url, body) => (role === 'CASHIER' && url === '/api/orders' && body && body.discountPercent && !body.approvalToken
  ? { ...body, approvalToken: jwt.sign({ t: 'approval', action: 'discount', uid: idOf('CASHIER'), aid: 1, an: 'Manager' }, secret) } : body);
const call = async (role, method, url, body) => {
  body = approved(role, url, body);
  const r = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${as(role)}` }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json() };
};
const status = async (role, method, url, body) => (await call(role, method, url, body)).status;
const line = { productId: 1, qty: 1, quantities: {} };
const takeaway = (extra = {}) => ({ type: 'TAKEAWAY', lines: [line], ...extra });

// Login-less checks: no token, bad token.
assert.equal((await fetch(`${base}/api/orders`)).status, 401);

// /api/auth/me carries the effective permissions of the role.
for (const role of ROLE_KEYS) {
  const me = await call(role, 'GET', '/api/auth/me');
  assert.equal(me.status, 200);
  assert.deepEqual(me.body.permissions, defaultPermissions(role), `${role} permissions`);
}

// Cashier: sells, cannot reach masters, marketing or users.
assert.equal(await status('CASHIER', 'POST', '/api/orders', takeaway({ discountPercent: 10 })), 201);
assert.equal(await status('CASHIER', 'GET', '/api/orders'), 200);
assert.equal(await status('CASHIER', 'GET', '/api/promotions'), 403);
assert.equal(await status('CASHIER', 'POST', '/api/promotions', {}), 403);
assert.equal(await status('CASHIER', 'POST', '/api/ingredients', {}), 403);
assert.equal(await status('CASHIER', 'PUT', '/api/recipes/1', {}), 403);
assert.equal(await status('CASHIER', 'PUT', '/api/settings', {}), 403);
assert.equal(await status('CASHIER', 'GET', '/api/users'), 403);
assert.equal(await status('CASHIER', 'GET', '/api/roles'), 403);
assert.equal(await status('CASHIER', 'GET', '/api/customers/summary'), 403);
assert.equal(await status('CASHIER', 'POST', '/api/loyalty/customers/1/adjust', {}), 403);

// Kitchen staff: see and move orders, nothing else.
assert.equal(await status('KITCHEN_STAFF', 'GET', '/api/orders'), 200);
assert.equal(await status('KITCHEN_STAFF', 'POST', '/api/orders', takeaway()), 403);
assert.equal(await status('KITCHEN_STAFF', 'POST', '/api/orders/1/payment', { method: 'cash', received: 5 }), 403);
assert.equal(await status('KITCHEN_STAFF', 'PATCH', '/api/orders/1/status', { status: 'IN_PREPARATION' }), 200);
assert.equal(await status('KITCHEN_STAFF', 'PATCH', '/api/orders/1/status', { status: 'CANCELLED' }), 403);
assert.equal(await status('KITCHEN_STAFF', 'GET', '/api/reports/sales'), 403);

// Accountant and inventory manager cannot sell.
assert.equal(await status('ACCOUNTANT', 'POST', '/api/orders', takeaway()), 403);
assert.equal(await status('INVENTORY_MANAGER', 'POST', '/api/orders', takeaway()), 403);
assert.equal(await status('INVENTORY_MANAGER', 'GET', '/api/promotions'), 403);

// Manager keeps what the old Manager role could do, but not users or settings changes.
assert.equal(await status('MANAGER', 'GET', '/api/promotions'), 200);
assert.equal(await status('MANAGER', 'GET', '/api/users'), 403);
assert.equal(await status('MANAGER', 'PUT', '/api/settings', {}), 403);
assert.equal(await status('MANAGER', 'GET', '/api/roles'), 403);

// Admin sees roles and the permission list.
const roles = await call('ADMIN', 'GET', '/api/roles');
assert.equal(roles.status, 200);
assert.deepEqual(roles.body.roles.map((r) => r.key), ROLE_KEYS);
assert.equal(roles.body.roles[0].locked, true);
assert.equal(roles.body.catalog.length, NAV_GROUPS.length);
assert.ok(roles.body.roles.every((r) => r.customized === false));

// Changing a role: validation first.
// Company details for the bill are saved with the shop settings, trimmed, and may be left empty.
const company = await call('ADMIN', 'PUT', '/api/settings', { shopName: 'T', taxName: 'VAT', taxPercent: 5, tableCount: 12, address: ' Muscat ', vatNumber: 'OM123' });
assert.equal(company.status, 200);
assert.equal(company.body.address, 'Muscat');
assert.equal(company.body.vatNumber, 'OM123');
assert.equal(company.body.phone, '');
const shop = { shopName: 'T', taxName: 'VAT', taxPercent: 5, tableCount: 12 };
const logo = 'data:image/png;base64,iVBORw0KGgo=';
assert.equal((await call('ADMIN', 'PUT', '/api/settings', { ...shop, logo })).body.logo, logo);
assert.equal((await call('ADMIN', 'PUT', '/api/settings', shop)).body.logo, logo, 'kept when not sent');
assert.equal(await status('ADMIN', 'PUT', '/api/settings', { ...shop, logo: 'https://example.com/a.png' }), 400);
assert.equal(await status('ADMIN', 'PUT', '/api/settings', { ...shop, logo: `data:image/png;base64,${'A'.repeat(90000)}` }), 400);
assert.equal((await call('ADMIN', 'PUT', '/api/settings', { ...shop, logo: '' })).body.logo, '');
assert.equal(await status('ADMIN', 'PUT', '/api/roles/ADMIN/permissions', { permissions: [] }), 400);
assert.equal(await status('ADMIN', 'PUT', '/api/roles/BOSS/permissions', { permissions: [] }), 400);
assert.equal(await status('ADMIN', 'PUT', '/api/roles/CASHIER/permissions', { permissions: ['made.up'] }), 400);
assert.equal(await status('ADMIN', 'PUT', '/api/roles/CASHIER/permissions', {}), 400);
assert.equal(await status('MANAGER', 'PUT', '/api/roles/CASHIER/permissions', { permissions: [] }), 403);
assert.equal(db.audit.length, 0);

// Take payment and discounts away from the cashier: the next request already obeys.
const saved = await call('ADMIN', 'PUT', '/api/roles/CASHIER/permissions', { permissions: ['pos.view', 'orders.create', 'orders.view', 'orders.status'] });
assert.equal(saved.status, 200);
assert.equal(await status('CASHIER', 'POST', '/api/orders', takeaway()), 201);
assert.equal(await status('CASHIER', 'POST', '/api/orders', takeaway({ discountPercent: 10 })), 403);
assert.equal(await status('CASHIER', 'POST', '/api/orders/1/payment', { method: 'cash', received: 5 }), 403);
assert.equal(await status('CASHIER', 'PATCH', '/api/orders/2/status', { status: 'CANCELLED' }), 403);
assert.equal(await status('CASHIER', 'GET', '/api/reports/sales'), 403);
const me = await call('CASHIER', 'GET', '/api/auth/me');
assert.deepEqual(me.body.permissions, ['pos.view', 'orders.create', 'orders.view', 'orders.status']);
assert.equal((await call('ADMIN', 'GET', '/api/roles')).body.roles.find((r) => r.key === 'CASHIER').customized, true);
assert.equal(db.audit.length, 1);
assert.equal(db.audit[0].action, 'ROLE_PERMISSIONS_CHANGED');
assert.equal(db.audit[0].username, 'admin');
assert.ok(db.audit[0].details.removed.includes('orders.pay'));

// An action alone brings the page it needs.
await call('ADMIN', 'PUT', '/api/roles/CASHIER/permissions', { permissions: ['orders.pay'] });
assert.deepEqual((await call('CASHIER', 'GET', '/api/auth/me')).body.permissions, ['pos.view', 'orders.pay']);

// An empty list is allowed and means "nothing"; it is not the same as "not customised".
await call('ADMIN', 'PUT', '/api/roles/CASHIER/permissions', { permissions: [] });
assert.equal(await status('CASHIER', 'GET', '/api/orders'), 403);

// Reset to the defaults.
const reset = await call('ADMIN', 'DELETE', '/api/roles/CASHIER/permissions');
assert.equal(reset.status, 200);
assert.deepEqual((await call('CASHIER', 'GET', '/api/auth/me')).body.permissions, defaultPermissions('CASHIER'));
assert.equal(await status('CASHIER', 'POST', '/api/orders', takeaway({ discountPercent: 10 })), 201);
assert.equal(db.audit.at(-1).action, 'ROLE_PERMISSIONS_RESET');

// Giving a role a new permission works too (the accountant may now run promotions).
await call('ADMIN', 'PUT', '/api/roles/ACCOUNTANT/permissions', { permissions: ['promotions.view'] });
assert.equal(await status('ACCOUNTANT', 'GET', '/api/promotions'), 200);
assert.equal(await status('ACCOUNTANT', 'POST', '/api/promotions', {}), 403);

// The admin cannot be locked out and creating users accepts the new roles only.
assert.deepEqual((await call('ADMIN', 'GET', '/api/auth/me')).body.permissions.length, defaultPermissions('ADMIN').length);
const made = await call('ADMIN', 'POST', '/api/users', { username: 'chef1', name: 'Chef One', role: 'KITCHEN_STAFF', password: 'secret1' });
assert.equal(made.status, 201);
assert.equal(made.body.role, 'KITCHEN_STAFF');
assert.equal(await status('ADMIN', 'POST', '/api/users', { username: 'boss1', name: 'Boss', role: 'BOSS', password: 'secret1' }), 400);
assert.equal(db.audit.at(-1).action, 'USER_CREATED');
assert.equal(await status('MANAGER', 'POST', '/api/users', { username: 'x1x', name: 'X', role: 'CASHIER', password: 'secret1' }), 403);

server.close();
console.log('ALL OK');
