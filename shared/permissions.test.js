import test from 'node:test';
import assert from 'node:assert/strict';
import { NAV_GROUPS, NAV_ITEMS, startPage, visibleNav } from './navigation.js';
import {
  ACTIONS, PERMISSION_KEYS, ROLE_KEYS, defaultPermissions, effectivePermissions, normalizePermissions, permissionCatalog,
} from './permissions.js';

const has = (role, saved) => { const set = new Set(effectivePermissions(role, saved)); return (key) => set.has(key); };

test('the menu follows the architecture document: Home plus ten groups', () => {
  assert.deepEqual(NAV_GROUPS.map((g) => g.label), ['Home', 'Sales', 'Masters', 'Marketing', 'Purchase', 'Inventory', 'Central Kitchen', 'Finance & Accounts', 'Payroll', 'Reports & Analytics', 'Administration']);
  assert.deepEqual(NAV_GROUPS.map((g) => g.items.length), [1, 8, 8, 6, 5, 7, 7, 11, 5, 11, 7]);
});

test('menu keys are unique and each page has a valid status', () => {
  const keys = NAV_ITEMS.map((i) => i.key);
  assert.equal(new Set(keys).size, keys.length);
  for (const i of NAV_ITEMS) {
    assert.ok(['ready', 'planned'].includes(i.status), i.key);
    assert.ok(i.icon, `${i.key} needs an icon`);
    for (const r of i.defaultRoles) assert.ok(ROLE_KEYS.includes(r), `${i.key}: unknown role ${r}`);
  }
});

test('every action points at a real page and a real permission', () => {
  const pages = new Set(NAV_ITEMS.map((i) => i.key));
  for (const a of ACTIONS) {
    assert.ok(pages.has(a.page), a.key);
    assert.ok(PERMISSION_KEYS.includes(a.requires), `${a.key} requires ${a.requires}`);
    for (const r of a.defaultRoles) assert.ok(ROLE_KEYS.includes(r), a.key);
  }
  assert.equal(new Set(PERMISSION_KEYS).size, PERMISSION_KEYS.length);
});

test('ADMIN always has everything, whatever is saved', () => {
  assert.deepEqual(effectivePermissions('ADMIN', []), PERMISSION_KEYS);
  assert.deepEqual(effectivePermissions('ADMIN'), PERMISSION_KEYS);
});

test('defaults keep what the existing roles could already do', () => {
  const manager = has('MANAGER');
  for (const p of ['pos.view', 'orders.create', 'orders.pay', 'customers.view', 'customers.edit', 'products.edit', 'ingredients.edit', 'recipes.edit',
    'promotions.edit', 'promotions.delete', 'loyalty.edit', 'loyalty.delete', 'reports.view', 'settings.view']) assert.ok(manager(p), p);
  for (const p of ['users.view', 'users.edit', 'users.roles', 'settings.edit', 'loyalty.adjust']) assert.ok(!manager(p), `manager must not have ${p}`);

  const cashier = has('CASHIER');
  for (const p of ['pos.view', 'orders.view', 'tables.view', 'orders.create', 'orders.pay', 'orders.discount', 'orders.void', 'orders.status', 'reports.view']) assert.ok(cashier(p), p);
  for (const p of ['customers.view', 'products.view', 'ingredients.view', 'recipes.view', 'promotions.view', 'loyalty.view', 'users.view', 'settings.view', 'settings.edit']) assert.ok(!cashier(p), `cashier must not have ${p}`);
});

test('kitchen staff see orders but cannot take money', () => {
  const kitchen = has('KITCHEN_STAFF');
  assert.ok(kitchen('orders.view') && kitchen('orders.status'));
  assert.ok(!kitchen('orders.pay') && !kitchen('orders.create') && !kitchen('orders.discount') && !kitchen('pos.view'));
  assert.equal(startPage(kitchen), 'orders');
});

test('inventory manager and accountant defaults', () => {
  const inv = has('INVENTORY_MANAGER');
  assert.ok(inv('ingredients.edit') && inv('stock_overview.view') && inv('purchase_orders.view'));
  assert.ok(!inv('orders.pay') && !inv('expenses.view'));
  const acc = has('ACCOUNTANT');
  assert.ok(acc('reports.view') && acc('tax_vat.view') && acc('expenses.view'));
  assert.ok(!acc('orders.pay') && !acc('products.edit') && !acc('users.view'));
});

test('a saved list replaces the defaults, even an empty one', () => {
  assert.deepEqual(effectivePermissions('CASHIER', []), []);
  assert.deepEqual(effectivePermissions('CASHIER', ['reports.view']), ['reports.view']);
});

test('actions bring the page they need, unknown keys are dropped, order is stable', () => {
  assert.deepEqual(normalizePermissions(['orders.pay', 'nonsense.view', 'orders.pay']), ['pos.view', 'orders.pay']);
  assert.deepEqual(normalizePermissions('x'), []);
  assert.deepEqual(normalizePermissions(['reports.view', 'pos.view']), ['pos.view', 'reports.view']);
});

test('unknown roles get nothing', () => {
  assert.deepEqual(effectivePermissions('ROOT'), []);
  assert.deepEqual(defaultPermissions('ROOT'), []);
});

test('the menu only shows pages a person may open, and hides empty groups', () => {
  const groups = visibleNav(has('ACCOUNTANT')).map((g) => g.key);
  assert.ok(groups.includes('finance') && groups.includes('reports'));
  assert.ok(!groups.includes('marketing'));
  assert.ok(!groups.includes('administration')); // Settings is for managers; everyone else has My Profile
  assert.deepEqual(visibleNav(has('MANAGER')).find((g) => g.key === 'administration').items.map((i) => i.key), ['settings', 'printers']);
  const adminLabels = visibleNav(has('ADMIN')).flatMap((g) => g.items.map((i) => i.key));
  assert.equal(adminLabels.length, NAV_ITEMS.length);
  assert.deepEqual(visibleNav(() => false), []);
});

test('the catalog lists every permission once', () => {
  const listed = permissionCatalog(NAV_GROUPS).flatMap((g) => g.pages.flatMap((p) => p.permissions.map((x) => x.key)));
  assert.deepEqual(listed, PERMISSION_KEYS);
});

test('permission lists saved before the POS was renamed keep working', () => {
  assert.deepEqual(normalizePermissions(['home.view', 'reports.view']), ['pos.view', 'reports.view']);
  assert.ok(!effectivePermissions('CASHIER', ['home.view', 'orders.pay']).includes('dashboard.view'));
});
