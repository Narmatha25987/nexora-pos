import test from 'node:test';
import assert from 'node:assert/strict';
import { NAV_GROUPS, NAV_ITEMS, groupOf, resolveRoute, routePath, startRoute } from './navigation.js';
import { effectivePermissions } from './permissions.js';

const has = (role) => { const set = new Set(effectivePermissions(role)); return (k) => set.has(k); };

test('every group and page has a description for the tiles', () => {
  for (const g of NAV_GROUPS) assert.ok(g.description, g.key);
  for (const i of NAV_ITEMS) assert.ok(i.description && i.description.length < 60, i.key);
});

test('addresses: landing page, page, and wrong ones', () => {
  const admin = has('ADMIN');
  assert.deepEqual(resolveRoute('#/inventory', admin), { group: 'inventory', page: null });
  assert.deepEqual(resolveRoute('#/masters/customers', admin), { group: 'masters', page: 'customers' });
  assert.equal(routePath('masters', 'customers'), '/masters/customers');
  assert.equal(routePath('masters'), '/masters');
  assert.equal(groupOf('customers'), 'masters');
  // a page that is not built, or in the wrong group, opens the module's landing page
  assert.deepEqual(resolveRoute('#/finance/general_ledger', admin), { group: 'finance', page: null });
  assert.deepEqual(resolveRoute('#/sales/customers', admin), { group: 'sales', page: null });
  // nonsense lands on the start page
  for (const bad of ['#/nope', '', '#/']) {
    assert.deepEqual(resolveRoute(bad, admin), startRoute(admin), bad);
  }
});

test('a cashier cannot reach master pages or modules she may not open, even by typing the address', () => {
  const cashier = has('CASHIER');
  assert.deepEqual(startRoute(cashier), { group: 'sales', page: 'pos' });
  assert.deepEqual(resolveRoute('#/masters/customers', cashier), startRoute(cashier));
  assert.deepEqual(resolveRoute('#/masters', cashier), startRoute(cashier));
  assert.deepEqual(resolveRoute('#/marketing/promotions', cashier), startRoute(cashier));
  // Administration holds Settings for her, so a typed Users address opens that module's tiles (without Users & Roles)
  assert.deepEqual(resolveRoute('#/administration/users', cashier), { group: 'administration', page: null });
  assert.deepEqual(resolveRoute('#/reports/reports', cashier), { group: 'reports', page: 'reports' });
});

test('nobody with no permissions gets a route', () => {
  assert.equal(resolveRoute('#/sales', () => false), null);
});

test('Home is a single page; managers start on it and cashiers go straight to the POS', () => {
  const admin = has('ADMIN');
  const manager = has('MANAGER');
  assert.deepEqual(startRoute(admin), { group: 'home', page: 'dashboard' });
  assert.deepEqual(startRoute(manager), { group: 'home', page: 'dashboard' });
  assert.deepEqual(startRoute(has('CASHIER')), { group: 'sales', page: 'pos' });
  // the module address opens its page; a cashier typing it ends up on the POS
  assert.deepEqual(resolveRoute('#/home', admin), { group: 'home', page: 'dashboard' });
  assert.deepEqual(resolveRoute('#/home/dashboard', has('CASHIER')), { group: 'sales', page: 'pos' });
});
