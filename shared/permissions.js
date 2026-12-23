// Roles and permissions. A permission is "<page>.view" (may open the page) or "<page>.<action>" (may do something on it).
// The defaults below are what each role gets until an admin changes it on Users & Roles. ADMIN always has everything
// and cannot be edited, so nobody can lock the shop out of its own settings.
import { NAV_ITEMS } from './navigation.js';

export const ROLES = [
  { key: 'ADMIN', label: 'Administrator', description: 'Everything, including users, roles and settings', locked: true },
  { key: 'MANAGER', label: 'Manager', description: 'Runs the shop: sales, masters, marketing, inventory, finance and reports' },
  { key: 'CASHIER', label: 'Cashier', description: 'Takes orders and payments' },
  { key: 'KITCHEN_STAFF', label: 'Kitchen Staff', description: 'Sees orders and moves them through the kitchen' },
  { key: 'INVENTORY_MANAGER', label: 'Inventory Manager', description: 'Ingredients, stock, purchasing and production' },
  { key: 'ACCOUNTANT', label: 'Accountant', description: 'Finance, VAT and reports' },
];
export const ROLE_KEYS = ROLES.map((r) => r.key);

const M = 'MANAGER';
const C = 'CASHIER';
const K = 'KITCHEN_STAFF';

// Things a person can do on a page. requires: the page that must also be open for the action to make sense.
export const ACTIONS = [
  { key: 'orders.create', page: 'pos', label: 'Create and send orders', requires: 'pos.view', defaultRoles: [M, C] },
  { key: 'orders.pay', page: 'pos', label: 'Take payment', requires: 'pos.view', defaultRoles: [M, C] },
  { key: 'orders.discount', page: 'pos', label: 'Give a manual discount', requires: 'pos.view', defaultRoles: [M, C] },
  { key: 'orders.void', page: 'orders', label: 'Void or cancel orders', requires: 'orders.view', defaultRoles: [M, C] },
  { key: 'orders.status', page: 'orders', label: 'Change the kitchen status of an order', requires: 'orders.view', defaultRoles: [M, C, K] },
  { key: 'customers.edit', page: 'customers', label: 'Edit customers', requires: 'customers.view', defaultRoles: [M] },
  { key: 'products.edit', page: 'products', label: 'Add and edit products and categories', requires: 'products.view', defaultRoles: [M] },
  { key: 'ingredients.edit', page: 'ingredients', label: 'Add and edit ingredients', requires: 'ingredients.view', defaultRoles: [M, 'INVENTORY_MANAGER'] },
  { key: 'categories.edit', page: 'categories', label: 'Add and edit categories and subcategories', requires: 'categories.view', defaultRoles: [M, 'INVENTORY_MANAGER'] },
  { key: 'uom.edit', page: 'uom', label: 'Add and edit units of measurement', requires: 'uom.view', defaultRoles: [M, 'INVENTORY_MANAGER'] },
  { key: 'modifiers.edit', page: 'modifiers', label: 'Add and edit modifiers and add-ons', requires: 'modifiers.view', defaultRoles: [M] },
  { key: 'suppliers.edit', page: 'suppliers', label: 'Add and edit suppliers', requires: 'suppliers.view', defaultRoles: [M, 'INVENTORY_MANAGER'] },
  { key: 'outlets.edit', page: 'outlets', label: 'Add and edit outlets', requires: 'outlets.view', defaultRoles: [] },
  { key: 'purchase_requests.create', page: 'purchase_requests', label: 'Raise purchase requests', requires: 'purchase_requests.view', defaultRoles: [M, 'INVENTORY_MANAGER', K] },
  { key: 'purchase_requests.approve', page: 'purchase_requests', label: 'Approve or reject purchase requests', requires: 'purchase_requests.view', defaultRoles: [M] },
  { key: 'purchase_orders.create', page: 'purchase_orders', label: 'Create purchase orders', requires: 'purchase_orders.view', defaultRoles: [M, 'INVENTORY_MANAGER'] },
  { key: 'purchase_orders.approve', page: 'purchase_orders', label: 'Approve or cancel purchase orders', requires: 'purchase_orders.view', defaultRoles: [M] },
  { key: 'grn.create', page: 'grn', label: 'Receive goods', requires: 'grn.view', defaultRoles: [M, 'INVENTORY_MANAGER'] },
  { key: 'supplier_invoices.create', page: 'supplier_invoices', label: 'Record supplier invoices', requires: 'supplier_invoices.view', defaultRoles: [M, 'ACCOUNTANT'] },
  { key: 'supplier_invoices.pay', page: 'supplier_invoices', label: 'Pay supplier invoices', requires: 'supplier_invoices.view', defaultRoles: [M, 'ACCOUNTANT'] },
  { key: 'purchase_returns.create', page: 'purchase_returns', label: 'Return goods to suppliers', requires: 'purchase_returns.view', defaultRoles: [M, 'INVENTORY_MANAGER'] },
  { key: 'outlet_requirements.create', page: 'outlet_requirements', label: 'Raise and cancel outlet requirements', requires: 'outlet_requirements.view', defaultRoles: [M, 'INVENTORY_MANAGER', K] },
  { key: 'production.create', page: 'production', label: 'Plan and complete production batches', requires: 'production.view', defaultRoles: [M, 'INVENTORY_MANAGER', K] },
  { key: 'quality_control.create', page: 'quality_control', label: 'Pass or reject finished goods', requires: 'quality_control.view', defaultRoles: [M, 'INVENTORY_MANAGER'] },
  { key: 'distribution.create', page: 'distribution', label: 'Send and receive deliveries to outlets', requires: 'distribution.view', defaultRoles: [M, 'INVENTORY_MANAGER', K] },
  { key: 'sub_kitchen.create', page: 'sub_kitchen', label: 'Plan and complete local preparation', requires: 'sub_kitchen.view', defaultRoles: [M, K] },
  { key: 'stock_adjustments.create', page: 'stock_adjustments', label: 'Adjust stock quantities', requires: 'stock_adjustments.view', defaultRoles: [M, 'INVENTORY_MANAGER'] },
  { key: 'stock_transfers.create', page: 'stock_transfers', label: 'Transfer stock between outlets', requires: 'stock_transfers.view', defaultRoles: [M, 'INVENTORY_MANAGER'] },
  { key: 'stock_count.create', page: 'stock_count', label: 'Count and post stock', requires: 'stock_count.view', defaultRoles: [M, 'INVENTORY_MANAGER'] },
  { key: 'wastage.create', page: 'wastage', label: 'Record wastage', requires: 'wastage.view', defaultRoles: [M, 'INVENTORY_MANAGER', K] },
  { key: 'employees.edit', page: 'employees', label: 'Add and edit employees and their pay', requires: 'employees.view', defaultRoles: [M] },
  { key: 'attendance.mark', page: 'attendance', label: 'Mark attendance and leave', requires: 'attendance.view', defaultRoles: [M] },
  { key: 'salary.process', page: 'salary', label: 'Create, adjust and cancel salary runs', requires: 'salary.view', defaultRoles: [M, 'ACCOUNTANT'] },
  { key: 'salary.approve', page: 'salary', label: 'Approve salary runs', requires: 'salary.view', defaultRoles: [M] },
  { key: 'salary.pay', page: 'salary', label: 'Mark salary as paid', requires: 'salary.view', defaultRoles: [M, 'ACCOUNTANT'] },
  { key: 'payroll_posting.post', page: 'payroll_posting', label: 'Send salary entries to Finance', requires: 'payroll_posting.view', defaultRoles: [M, 'ACCOUNTANT'] },
  { key: 'recipes.edit', page: 'recipes', label: 'Edit recipes', requires: 'recipes.view', defaultRoles: [M] },
  { key: 'promotions.edit', page: 'promotions', label: 'Create and edit offers', requires: 'promotions.view', defaultRoles: [M] },
  { key: 'promotions.delete', page: 'promotions', label: 'Delete offers', requires: 'promotions.view', defaultRoles: [M] },
  { key: 'discounts.edit', page: 'discounts', label: 'Add and edit discount presets', requires: 'discounts.view', defaultRoles: [M] },
  { key: 'shift.operate', page: 'pos', label: 'Open and close own shift, pay in and out of the drawer', requires: 'pos.view', defaultRoles: [M, C] },
  { key: 'availability.toggle', page: 'pos', label: 'Mark products and ingredients sold out or available from the till', requires: 'pos.view', defaultRoles: [M, C] },
  { key: 'drawer.payout', page: 'cash_register', label: 'Pay cash out of the drawer without a manager PIN, and hold a manager PIN', requires: 'cash_register.view', defaultRoles: [M] },
  { key: 'day.close', page: 'cash_register', label: 'Close the business day and see every cashier shift', requires: 'cash_register.view', defaultRoles: [M] },
  { key: 'loyalty.edit', page: 'loyalty', label: 'Create and edit loyalty programs', requires: 'loyalty.view', defaultRoles: [M] },
  { key: 'loyalty.delete', page: 'loyalty', label: 'Delete loyalty programs', requires: 'loyalty.view', defaultRoles: [M] },
  { key: 'loyalty.adjust', page: 'loyalty', label: 'Adjust customer points', requires: 'loyalty.view', defaultRoles: [] },
  { key: 'users.edit', page: 'users', label: 'Add and edit users', requires: 'users.view', defaultRoles: [] },
  { key: 'users.roles', page: 'users', label: 'Change role permissions', requires: 'users.view', defaultRoles: [] },
  { key: 'settings.edit', page: 'settings', label: 'Change shop settings', requires: 'settings.view', defaultRoles: [] },
];

// Every permission, in menu order: each page's "view" first, then its actions.
export const PERMISSIONS = NAV_ITEMS.flatMap((item) => [
  { key: `${item.key}.view`, page: item.key, kind: 'view', label: 'Open page', defaultRoles: item.defaultRoles },
  ...ACTIONS.filter((a) => a.page === item.key).map((a) => ({ ...a, kind: 'action' })),
]);
export const PERMISSION_KEYS = PERMISSIONS.map((p) => p.key);
const BY_KEY = new Map(PERMISSIONS.map((p) => [p.key, p]));

export const isPermission = (key) => BY_KEY.has(key);
export const isRole = (role) => ROLE_KEYS.includes(role);

export function defaultPermissions(role) {
  if (role === 'ADMIN') return [...PERMISSION_KEYS];
  return PERMISSIONS.filter((p) => p.defaultRoles.includes(role)).map((p) => p.key);
}

// Cleans a list from the database or the screen: only known permissions, no repeats, and every action brings
// the page it needs. Result is in menu order.
// Lists saved before the POS screen was renamed still say "home.view": that was the POS screen.
const LEGACY = { 'home.view': 'pos.view' };

export function normalizePermissions(list) {
  const wanted = new Set();
  for (const key of (Array.isArray(list) ? list : []).map((k) => LEGACY[k] || k)) {
    if (!BY_KEY.has(key)) continue;
    wanted.add(key);
    const need = BY_KEY.get(key).requires;
    if (need) wanted.add(need);
  }
  return PERMISSION_KEYS.filter((k) => wanted.has(k));
}

// What a role may do: ADMIN everything; otherwise the admin's saved list, or the defaults when none was saved.
export function effectivePermissions(role, saved) {
  if (role === 'ADMIN') return [...PERMISSION_KEYS];
  if (!isRole(role)) return [];
  return normalizePermissions(Array.isArray(saved) ? saved : defaultPermissions(role));
}

// The permission screen: groups > pages > permissions.
export function permissionCatalog(groups) {
  return groups.map((g) => ({
    key: g.key, label: g.label,
    pages: g.items.map((item) => ({
      key: item.key, label: item.label, status: item.status, phase: item.phase ?? null,
      permissions: PERMISSIONS.filter((p) => p.page === item.key).map(({ key, kind, label, requires }) => ({ key, kind, label, requires: requires || null })),
    })),
  }));
}
