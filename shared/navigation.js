// The sidebar menu, as plain data shared by the screen and the permission rules.
// status: 'ready' = the screen exists; 'planned' = not built yet (shown dimmed, never opens a fake page).
// phase: the development phase that builds it, or null when it is not scheduled yet.
// defaultRoles: roles (besides ADMIN, who always has everything) that may open the page until an admin changes it.
// icon: a name from frontend/src/navIcons.jsx.

const M = 'MANAGER';
const C = 'CASHIER';
const K = 'KITCHEN_STAFF';
const I = 'INVENTORY_MANAGER';
const A = 'ACCOUNTANT';

export const NAV_GROUPS = [
  {
    // direct: the menu item opens its single page straight away (no tiles page in between).
    key: 'home', direct: true, description: "Today's numbers, charts and shortcuts", label: 'Home', items: [
      { key: 'dashboard', description: "Today's sales, live shop status and charts", label: 'Home', icon: 'dashboard', status: 'ready', defaultRoles: [M, A] },
    ],
  },
  {
    key: 'sales', description: 'Orders, tables, bills and everything at the counter', label: 'Sales', items: [
      { key: 'pos', description: 'Take orders, add items and collect payment', label: 'POS', icon: 'pos', status: 'ready', defaultRoles: [M, C] },
      { key: 'orders', description: 'Kitchen queue, unpaid, held and finished orders', label: 'Orders', icon: 'orders', status: 'ready', defaultRoles: [M, C, K] },
      { key: 'tables', description: 'Table status and table orders', label: 'Tables', icon: 'tables', status: 'ready', defaultRoles: [M, C] },
      { key: 'sales_history', description: 'Past bills and sales records', label: 'Sales History', icon: 'history', status: 'planned', phase: 9, defaultRoles: [M, C, A] },
      { key: 'combo_sales', description: 'Reusable product bundles sold at a combo price', label: 'Combo Sales', icon: 'combo', status: 'planned', phase: 3, defaultRoles: [M] },
      { key: 'reservations', description: 'Table bookings and guests', label: 'Reservations', icon: 'reservations', status: 'planned', phase: null, defaultRoles: [M, C] },
      { key: 'delivery_orders', description: 'Orders to be delivered', label: 'Delivery Orders', icon: 'delivery', status: 'planned', phase: null, defaultRoles: [M, C, K] },
      { key: 'kds', description: "Kitchen display screen and order tickets for each outlet", label: "KDS / KOT", icon: 'kds', status: 'planned', phase: 5, defaultRoles: [M, C, K] },
    ],
  },
  {
    key: 'masters', description: 'The core lists the shop runs on', label: 'Masters', items: [
      { key: 'customers', description: 'Customer list, spending and credit owed', label: 'Customers', icon: 'customers', status: 'ready', defaultRoles: [M, A] },
      { key: 'products', description: 'Menu items, prices, barcodes and photos', label: 'Products', icon: 'products', status: 'ready', defaultRoles: [M, I, A] },
      { key: 'categories', description: 'Menu categories and subcategories', label: 'Categories & Subcategories', icon: 'categories', status: 'ready', defaultRoles: [M, I] },
      { key: 'uom', description: 'Units and conversion factors', label: 'Units of Measurement (UOM)', icon: 'uom', status: 'ready', defaultRoles: [M, I] },
      { key: 'ingredients', description: 'Raw materials, costs and availability', label: 'Ingredients', icon: 'ingredients', status: 'ready', defaultRoles: [M, I, K] },
      { key: 'recipes', description: 'Ingredients, quantities and costing per product', label: 'Recipes', icon: 'recipes', status: 'ready', defaultRoles: [M, I, K, A] },
      { key: 'modifiers', description: 'Extras and add-ons with their own price', label: 'Modifiers & Add-ons', icon: 'modifiers', status: 'ready', defaultRoles: [M] },
      { key: 'suppliers', description: 'Supplier details and terms', label: 'Suppliers', icon: 'suppliers', status: 'ready', defaultRoles: [M, I, A] },
    ],
  },
  {
    key: 'marketing', description: 'Offers, loyalty and campaigns', label: 'Marketing', items: [
      { key: 'promotions', description: 'Percent, flat, buy X get Y and other offers', label: 'Promotions', icon: 'promotions', status: 'ready', defaultRoles: [M] },
      { key: 'discounts', description: 'Staff, sample and other ready-made discount percentages', label: 'Discount Presets', icon: 'discounts', status: 'ready', defaultRoles: [M] },
      { key: 'loyalty', description: 'Points earning and redemption programs', label: 'Loyalty', icon: 'loyalty', status: 'ready', defaultRoles: [M] },
      { key: 'combo_offers', description: 'Promotional bundles with a fixed price', label: 'Combo Offers', icon: 'comboOffers', status: 'planned', phase: 3, defaultRoles: [M] },
      { key: 'coupons', description: 'Coupon codes and vouchers', label: 'Coupons & Vouchers', icon: 'coupons', status: 'planned', phase: 3, defaultRoles: [M] },
      { key: 'campaigns', description: 'Marketing campaigns', label: 'Campaigns', icon: 'campaigns', status: 'planned', phase: null, defaultRoles: [M] },
    ],
  },
  {
    key: 'purchase', description: "Requests, orders, goods received and supplier bills", label: "Purchase", items: [
      { key: 'purchase_requests', description: "Outlets and kitchens ask for materials", label: "Purchase Requests", icon: 'purchaseRequest', status: 'ready', phase: 4, defaultRoles: [M, I, K] },
      { key: 'purchase_orders', description: "Order ingredients from suppliers", label: "Purchase Orders", icon: 'purchase', status: 'ready', phase: 4, defaultRoles: [M, I, A] },
      { key: 'grn', description: "Receive and check delivered goods", label: "Goods Received Notes (GRN)", icon: 'grn', status: 'ready', phase: 4, defaultRoles: [M, I, A] },
      { key: 'supplier_invoices', description: "Match supplier bills to goods received", label: "Supplier Invoices", icon: 'supplierInvoice', status: 'ready', phase: 4, defaultRoles: [M, A] },
      { key: 'purchase_returns', description: "Send goods back to the supplier", label: "Purchase Returns", icon: 'purchaseReturn', status: 'ready', phase: 4, defaultRoles: [M, I, A] },
    ],
  },
  {
    key: 'inventory', description: "Stock, batches, wastage and valuation", label: "Inventory", items: [
      { key: 'stock_overview', description: "Raw materials and finished goods, with alerts", label: "Stock Overview", icon: 'stock', status: 'ready', phase: 5, defaultRoles: [M, I, K, A] },
      { key: 'outlet_stock', description: "Stock held at each outlet", label: "Outlet Stock", icon: 'outletStock', status: 'ready', phase: 5, defaultRoles: [M, I, K] },
      { key: 'stock_transfers', description: "Move stock between outlets", label: "Stock Transfers", icon: 'transfer', status: 'ready', phase: 5, defaultRoles: [M, I] },
      { key: 'stock_adjustments', description: "Correct stock quantities", label: "Stock Adjustments", icon: 'adjust', status: 'ready', phase: 5, defaultRoles: [M, I] },
      { key: 'stock_count', description: "Count stock and compare with the system", label: "Stock Count", icon: 'count', status: 'ready', phase: 5, defaultRoles: [M, I] },
      { key: 'wastage', description: "Record wastage and track batches and expiry dates", label: "Wastage & Expiry Management", icon: 'wastage', status: 'ready', phase: 5, defaultRoles: [M, I, K] },
      { key: 'stock_valuation', description: "Value of stock on hand", label: "Stock Valuation", icon: 'valuation', status: 'ready', phase: 5, defaultRoles: [M, I, A] },
    ],
  },
  {
    key: 'central_kitchen', description: "Planning, production, quality and distribution", label: "Central Kitchen", items: [
      { key: 'outlet_requirements', description: "What each outlet needs, and the production plan", label: "Outlet Requirements & Planning", icon: 'requirements', status: 'ready', phase: 6, defaultRoles: [M, I, K] },
      { key: 'production', description: "Batches and production runs from recipes (BOM)", label: "Production / Batch Processing", icon: 'production', status: 'ready', phase: 6, defaultRoles: [M, I, K] },
      { key: 'rm_consumption', description: "Materials used by each batch", label: "Raw Material Consumption", icon: 'rmConsumption', status: 'ready', phase: 6, defaultRoles: [M, I, K] },
      { key: 'batch_costing', description: "Real cost of every batch", label: "Batch Production & Costing", icon: 'batchCosting', status: 'ready', phase: 6, defaultRoles: [M, I, A] },
      { key: 'quality_control', description: "Check finished goods before they leave", label: "Finished Goods & Quality Control", icon: 'qc', status: 'ready', phase: 6, defaultRoles: [M, I, K] },
      { key: 'distribution', description: "Send finished goods to the outlets", label: "Distribution to Outlets", icon: 'distribution', status: 'ready', phase: 6, defaultRoles: [M, I, K] },
      { key: 'sub_kitchen', description: "Preparation done inside an outlet", label: "Sub Kitchen & Local Preparation", icon: 'subKitchen', status: 'ready', phase: 6, defaultRoles: [M, K] },
    ],
  },
  {
    key: 'finance', description: "Ledger, cash, VAT, expenses and posting", label: "Finance & Accounts", items: [
      { key: 'general_ledger', description: "Accounts and journal entries", label: "General Ledger", icon: 'ledger', status: 'planned', phase: 7, defaultRoles: [M, A] },
      { key: 'payables_receivables', description: "What we owe and what is owed to us", label: "Accounts Payable / Receivable", icon: 'payable', status: 'planned', phase: 7, defaultRoles: [M, A] },
      { key: 'cash_bank', description: "Cash and bank balances", label: "Cash & Bank", icon: 'bank', status: 'planned', phase: 7, defaultRoles: [M, A] },
      { key: 'expenses', description: "Record and review business expenses", label: "Expenses", icon: 'expenses', status: 'planned', phase: 7, defaultRoles: [M, A] },
      { key: 'payments', description: "Payment methods and settlements", label: "Payment Management", icon: 'payments', status: 'planned', phase: 7, defaultRoles: [M, A] },
      { key: 'recipe_costing', description: "Cost, margin and profitability per recipe", label: "Recipe Costing & Profitability", icon: 'costing', status: 'planned', phase: 7, defaultRoles: [M, I, A] },
      { key: 'tax_vat', description: "VAT rates and tax classes", label: "Tax & VAT Management", icon: 'tax', status: 'planned', phase: 7, defaultRoles: [M, A] },
      { key: 'cash_register', description: "Open, close and balance the cash drawer", label: "Cash Register & Cash Closing", icon: 'cash', status: 'ready', phase: 7, defaultRoles: [M, C, A] },
      { key: 'refunds', description: "Refunds and returned items", label: "Refunds & Returns", icon: 'refunds', status: 'planned', phase: 7, defaultRoles: [M, C, A] },
      { key: 'pos_posting', description: "Automatic stock and finance entries from sales", label: "POS Posting", icon: 'posting', status: 'planned', phase: 7, defaultRoles: [M, A] },
      { key: 'financial_reports', description: "Trial balance, balance sheet and statements", label: "Financial Reports", icon: 'financeReport', status: 'planned', phase: 7, defaultRoles: [M, A] },
    ],
  },
  {
    key: 'payroll', description: "Employees, attendance, salary and payslips", label: "Payroll", items: [
      { key: 'employees', description: "Staff records", label: "Employee Master", icon: 'employees', status: 'ready', defaultRoles: [M] },
      { key: 'attendance', description: "Daily attendance and leave", label: "Attendance & Leave", icon: 'attendance', status: 'ready', defaultRoles: [M] },
      { key: 'salary', description: "Monthly salary run", label: "Salary Processing", icon: 'salary', status: 'ready', defaultRoles: [M, A] },
      { key: 'payslips', description: "Salary slips for each employee", label: "Payslips", icon: 'payslip', status: 'ready', defaultRoles: [M, A] },
      { key: 'payroll_posting', description: "Send salary entries to Finance", label: "Payroll Posting", icon: 'posting', status: 'ready', defaultRoles: [M, A] },
    ],
  },
  {
    key: 'reports', description: "Sales, profit and performance", label: "Reports & Analytics", items: [
      { key: 'reports', description: "Daily sales, payments and top products", label: "Sales Reports", icon: 'reports', status: 'ready', defaultRoles: [M, C, A] },
      { key: 'outlet_performance', description: "Compare outlets", label: "Outlet Performance", icon: 'outletPerf', status: 'planned', phase: 9, defaultRoles: [M, A] },
      { key: 'profit_loss', description: "Income, costs and profit", label: "Profit & Loss", icon: 'profit', status: 'planned', phase: 9, defaultRoles: [M, A] },
      { key: 'cash_flow', description: "Money in and out", label: "Cash Flow", icon: 'cashFlow', status: 'planned', phase: 9, defaultRoles: [M, A] },
      { key: 'product_performance', description: "Best and worst selling products", label: "Product Performance", icon: 'performance', status: 'planned', phase: 9, defaultRoles: [M, A] },
      { key: 'ingredient_consumption', description: "What was used and when", label: "Ingredient Consumption", icon: 'consumption', status: 'planned', phase: 9, defaultRoles: [M, I, A] },
      { key: 'inventory_reports', description: "Stock valuation and movement", label: "Inventory Reports", icon: 'inventoryReport', status: 'planned', phase: 9, defaultRoles: [M, I, A] },
      { key: 'production_cost', description: "Cost of production by batch and product", label: "Production Cost", icon: 'productionCost', status: 'planned', phase: 9, defaultRoles: [M, I, A] },
      { key: 'wastage_report', description: "What was wasted, and why", label: "Wastage Report", icon: 'wastageReport', status: 'planned', phase: 9, defaultRoles: [M, I, A] },
      { key: 'customer_reports', description: "Visits, spending and loyalty", label: "Customer Reports", icon: 'customerReport', status: 'planned', phase: 9, defaultRoles: [M, A] },
      { key: 'promotion_performance', description: "How well each offer works", label: "Promotion Performance", icon: 'promoReport', status: 'planned', phase: 9, defaultRoles: [M, A] },
    ],
  },
  {
    key: 'administration', description: 'Users, settings and system tools', label: 'Administration', items: [
      { key: 'users', description: 'Logins, roles and permissions', label: 'Users & Roles', icon: 'users', status: 'ready', defaultRoles: [] },
      { key: 'settings', description: 'Shop, tables, tax and theme', label: 'Settings', icon: 'settings', status: 'ready', defaultRoles: [M, C, K, I, A] },
      { key: 'outlets', description: 'Branches and outlets, each with its own stock and sales', label: 'Outlet Management', icon: 'outlets', status: 'ready', defaultRoles: [] },
      { key: 'localization', description: 'Currency, language and Arabic layout', label: 'Currency & Localization', icon: 'localization', status: 'planned', phase: 10, defaultRoles: [] },
      { key: 'printers', description: 'Receipt and kitchen ticket printing', label: 'Printer & Receipt Settings', icon: 'printer', status: 'planned', phase: null, defaultRoles: [M] },
      { key: 'audit_logs', description: 'Who changed what and when', label: 'Audit Logs', icon: 'audit', status: 'planned', phase: null, defaultRoles: [] },
      { key: 'sync_backup', description: 'Data sync and backups', label: 'Sync & Backup', icon: 'sync', status: 'planned', phase: null, defaultRoles: [] },
    ],
  },
];

export const NAV_ITEMS = NAV_GROUPS.flatMap((g) => g.items.map((item) => ({ ...item, group: g.key })));
export const navItem = (key) => NAV_ITEMS.find((i) => i.key === key);

// What the menu shows for a person: only the groups and pages they may open. `has` is a permission check.
export function visibleNav(has) {
  return NAV_GROUPS
    .map((g) => ({ ...g, items: g.items.filter((i) => has(`${i.key}.view`)) }))
    .filter((g) => g.items.length > 0);
}

// The first built page a person may open (where they land after login).
export function startPage(has) {
  return NAV_ITEMS.find((i) => i.status === 'ready' && has(`${i.key}.view`))?.key || null;
}

// The three POS views share one screen.
export const POS_VIEWS = { pos: 'POS', orders: 'Orders', tables: 'Tables' };

// ---- Addresses: #/<group> is a module landing page, #/<group>/<page> is a page. Browser back / forward walk through them.
export const groupOf = (pageKey) => NAV_ITEMS.find((i) => i.key === pageKey)?.group || null;
export const routePath = (group, page) => `/${group}${page ? `/${page}` : ''}`;

// The first built page a person may open, as a route.
export function startRoute(has) {
  const key = startPage(has);
  return key ? { group: groupOf(key), page: key } : null;
}

// Turns an address into a route the person may really open, or the start route when it is wrong or not allowed.
export function resolveRoute(hash, has) {
  const [group, page] = String(hash || '').replace(/^#?\/?/, '').split('/');
  const g = visibleNav(has).find((x) => x.key === group);
  if (!g) return startRoute(has);
  // A module with a single page (Home) opens that page straight away.
  if (g.direct) return { group: g.key, page: g.items.find((i) => i.status === 'ready')?.key || null };
  // A page that is not built, not allowed or not in this module opens the module's landing page instead.
  const item = g.items.find((i) => i.key === page);
  return { group: g.key, page: item && item.status === 'ready' ? item.key : null };
}
