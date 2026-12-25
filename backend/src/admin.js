import bcrypt from 'bcryptjs';
import { ROLE_KEYS } from '../../shared/permissions.js';
import { userJson } from './auth.js';
import { audit, needs } from './permissions.js';
import { BadRequest } from './errors.js';
import { checkParent } from './phase2.js';

const text = (value, max) => String(value ?? '').trim().slice(0, max);
const round = (n) => Math.round(n * 1000) / 1000;
const DAY = 86_400_000;

const productJson = (p) => ({
  id: p.id, sku: p.sku, name: p.name, barcode: p.barcode || '', price: Number(p.price), imageUrl: p.imageUrl || '',
  isActive: p.isActive, categoryId: p.categoryId, category: p.category.name, recipeCount: p._count.recipe,
});
const productInclude = { category: true, _count: { select: { recipe: true } } };

const settingsJson = (s) => ({
  shopName: s.shopName, currencyCode: s.currencyCode, decimals: s.decimals, taxName: s.taxName,
  taxPercent: Number(s.taxPercent), tableCount: s.tableCount,
  address: s.address || '', phone: s.phone || '', vatNumber: s.vatNumber || '', receiptFooter: s.receiptFooter || '', logo: s.logo || '',
});

const duplicate = (what) => (error) => {
  if (error.code === 'P2002') throw new BadRequest(`Another ${what} already uses this ${(error.meta?.target || []).includes('barcode') ? 'barcode' : (error.meta?.target || []).includes('sku') ? 'code' : 'name'}.`);
  throw error;
};

// A split bill counts each part under its own payment method.
const paymentParts = (o) => (o.paymentMethod === 'split' && Array.isArray(o.paymentSplits) && o.paymentSplits.length ? o.paymentSplits.map((p) => ({ method: p.method, amount: Number(p.amount) })) : [{ method: o.paymentMethod, amount: Number(o.total) }]);
const paymentGroups = (orders) => {
  const map = new Map();
  for (const o of orders) for (const p of paymentParts(o)) { const g = map.get(p.method) || { key: p.method, bills: 0, amount: 0 }; g.bills += 1; g.amount += p.amount; map.set(p.method, g); }
  return [...map.values()].map((g) => ({ ...g, amount: Math.round(g.amount * 1000) / 1000 })).sort((a, b) => b.amount - a.amount);
};

export function adminRoutes(app, prisma, route) {
  // ---- Customers: list with totals, and editing (the POS already adds and searches them) ----
  app.get('/api/customers/summary', route(async (req, res) => {
    const rows = await prisma.customer.findMany({
      orderBy: { name: 'asc' },
      include: { orders: { select: { total: true, paymentMethod: true, status: true, createdAt: true } } },
    });
    res.json(rows.map((c) => {
      const billed = c.orders.filter((o) => o.paymentMethod && o.status !== 'CANCELLED');
      return {
        id: c.id, name: c.name, mobile: c.mobile, createdAt: c.createdAt, orders: billed.length,
        spent: round(billed.reduce((t, o) => t + Number(o.total), 0)),
        creditDue: round(billed.filter((o) => o.paymentMethod === 'credit').reduce((t, o) => t + Number(o.total), 0)),
        lastOrder: c.orders.length ? new Date(Math.max(...c.orders.map((o) => +o.createdAt))) : null,
      };
    }));
  }));

  app.put('/api/customers/:id', needs('customers.edit'), route(async (req, res) => {
    const name = text(req.body?.name, 80);
    const mobile = String(req.body?.mobile || '').replace(/[\s-]/g, '');
    if (!name || !/^\+?\d{8,15}$/.test(mobile)) throw new BadRequest('Enter a name and a mobile number (8 to 15 digits).');
    const row = await prisma.customer.update({ where: { id: Number(req.params.id) || 0 }, data: { name, mobile } }).catch((error) => {
      if (error.code === 'P2002') throw new BadRequest('This mobile number belongs to another customer.');
      if (error.code === 'P2025') throw new BadRequest('Customer not found.');
      throw error;
    });
    res.json({ id: row.id, name: row.name, mobile: row.mobile });
  }));

  // ---- Users and roles (admin only: the whole /api/users path is guarded in app.js) ----
  const ROLES = ROLE_KEYS;
  // A person's own outlet (empty = the main outlet).
  const outletOf = async (value) => {
    if (value === undefined || value === null || value === '') return null;
    const id = Number(value);
    if (!Number.isInteger(id) || !(await prisma.outlet.findUnique({ where: { id } }))) throw new BadRequest('Choose a valid outlet.');
    return id;
  };
  const userRow = (u) => ({ ...userJson(u), isActive: u.isActive, createdAt: u.createdAt });

  app.get('/api/users', route(async (req, res) => {
    res.json((await prisma.user.findMany({ orderBy: [{ isActive: 'desc' }, { username: 'asc' }] })).map(userRow));
  }));

  app.post('/api/users', route(async (req, res) => {
    const username = text(req.body?.username, 40).toLowerCase();
    const name = text(req.body?.name, 60);
    const role = req.body?.role;
    const password = String(req.body?.password || '');
    const outletId = await outletOf(req.body?.outletId);
    if (!/^[a-z0-9._-]{3,40}$/.test(username)) throw new BadRequest('Username: 3 to 40 letters, numbers, dot, dash or underscore.');
    if (!name) throw new BadRequest('Enter the full name.');
    if (!ROLES.includes(role)) throw new BadRequest('Choose a role.');
    if (password.length < 6) throw new BadRequest('Password must be at least 6 characters.');
    const row = await prisma.user.create({ data: { username, name, role, outletId, passwordHash: await bcrypt.hash(password, 10) } }).catch((error) => {
      if (error.code === 'P2002') throw new BadRequest('This username is already taken.');
      throw error;
    });
    await audit(prisma, req, { action: 'USER_CREATED', entity: 'User', entityId: row.id, details: { username, role } });
    res.status(201).json(userRow(row));
  }));

  app.put('/api/users/:id', route(async (req, res) => {
    const id = Number(req.params.id) || 0;
    const name = text(req.body?.name, 60);
    const role = req.body?.role;
    const isActive = req.body?.isActive !== false;
    const password = String(req.body?.password || '');
    if (!name) throw new BadRequest('Enter the full name.');
    if (!ROLES.includes(role)) throw new BadRequest('Choose a role.');
    if (password && password.length < 6) throw new BadRequest('Password must be at least 6 characters.');
    // An admin cannot lock themselves out.
    if (id === req.user.id && (role !== 'ADMIN' || !isActive)) throw new BadRequest('You cannot remove your own admin access or switch yourself off.');
    const data = { name, role, isActive };
    if (req.body && 'outletId' in req.body) data.outletId = await outletOf(req.body.outletId);
    if (password) data.passwordHash = await bcrypt.hash(password, 10);
    const before = await prisma.user.findUnique({ where: { id } });
    const row = await prisma.user.update({ where: { id }, data }).catch((error) => {
      if (error.code === 'P2025') throw new BadRequest('User not found.');
      throw error;
    });
    await audit(prisma, req, {
      action: 'USER_UPDATED', entity: 'User', entityId: id,
      details: { username: row.username, roleFrom: before?.role, roleTo: role, isActive, passwordReset: Boolean(password) },
    });
    res.json(userRow(row));
  }));

  // ---- Categories (a category may sit under one main category) ----
  const categoryJson = (c, all, counts) => {
    const parent = c.parentId ? all.find((k) => k.id === c.parentId) : null;
    return {
      id: c.id, name: c.name, sortOrder: c.sortOrder, isActive: c.isActive, parentId: c.parentId ?? null, parentName: parent?.name || '',
      path: parent ? `${parent.name} › ${c.name}` : c.name, products: counts?.get(c.id) ?? c._count?.products ?? 0,
      subcategories: all.filter((k) => k.parentId === c.id).length,
    };
  };

  app.get('/api/categories', route(async (req, res) => {
    const rows = await prisma.category.findMany({ orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }], include: { _count: { select: { products: true } } } });
    // Main categories first, each followed by its subcategories.
    const ordered = rows.filter((c) => !c.parentId).flatMap((c) => [c, ...rows.filter((k) => k.parentId === c.id)]);
    res.json(ordered.map((c) => categoryJson(c, rows)));
  }));

  const categoryData = (body = {}) => {
    const name = text(body.name, 60);
    if (!name) throw new BadRequest('Enter a category name.');
    const sortOrder = Number.isInteger(Number(body.sortOrder)) ? Number(body.sortOrder) : 0;
    return { name, sortOrder, isActive: body.isActive !== false };
  };

  app.post('/api/categories', route(async (req, res) => {
    const data = categoryData(req.body);
    data.parentId = await checkParent(prisma, 0, req.body || {});
    if (req.body?.sortOrder === undefined) data.sortOrder = ((await prisma.category.aggregate({ _max: { sortOrder: true } }))._max.sortOrder ?? 0) + 1;
    const row = await prisma.category.create({ data }).catch(duplicate('category'));
    const all = await prisma.category.findMany();
    res.status(201).json(categoryJson(row, all, new Map([[row.id, 0]])));
  }));

  app.put('/api/categories/:id', route(async (req, res) => {
    const id = Number(req.params.id) || 0;
    const data = categoryData(req.body);
    // Older screens do not send parentId: leave the position alone then.
    if (req.body && 'parentId' in req.body) data.parentId = await checkParent(prisma, id, req.body);
    const row = await prisma.category.update({ where: { id }, data }).catch(duplicate('category'));
    const all = await prisma.category.findMany();
    res.json(categoryJson(row, all));
  }));

  // ---- Products ----
  app.get('/api/products', route(async (req, res) => {
    const rows = await prisma.product.findMany({
      orderBy: [{ category: { sortOrder: 'asc' } }, { sortOrder: 'asc' }, { name: 'asc' }], include: productInclude,
    });
    res.json(rows.map(productJson));
  }));

  async function productData(body = {}) {
    const price = Number(body.price);
    const imageUrl = text(body.imageUrl, 300);
    const data = {
      sku: text(body.sku, 40), name: text(body.name, 80), barcode: text(body.barcode, 60) || null, price,
      imageUrl: imageUrl || null, isActive: body.isActive !== false, categoryId: Number(body.categoryId) || 0,
    };
    if (!data.sku || !data.name) throw new BadRequest('Code and name are required.');
    if (!Number.isFinite(price) || price < 0 || price > 10_000_000) throw new BadRequest('Enter a price of 0 or more.');
    if (imageUrl && !/^(\/|https?:\/\/)/.test(imageUrl)) throw new BadRequest('Image link must start with / or https://');
    if (!(await prisma.category.findUnique({ where: { id: data.categoryId } }))) throw new BadRequest('Choose a category.');
    return data;
  }

  app.post('/api/products', route(async (req, res) => {
    const data = await productData(req.body);
    data.sortOrder = ((await prisma.product.aggregate({ where: { categoryId: data.categoryId }, _max: { sortOrder: true } }))._max.sortOrder ?? -1) + 1;
    const row = await prisma.product.create({ data, include: productInclude }).catch(duplicate('product'));
    res.status(201).json(productJson(row));
  }));

  app.put('/api/products/:id', route(async (req, res) => {
    const data = await productData(req.body);
    const row = await prisma.product.update({ where: { id: Number(req.params.id) || 0 }, data, include: productInclude })
      .catch((error) => { if (error.code === 'P2025') throw new BadRequest('Product not found.'); return duplicate('product')(error); });
    res.json(productJson(row));
  }));

  // ---- Settings (everyone may read, only an admin may change) ----
  app.get('/api/settings', route(async (req, res) => {
    const s = await prisma.setting.findUnique({ where: { id: 1 } });
    if (!s) throw new BadRequest('No data yet. Run "npm run seed" in the backend folder.');
    res.json(settingsJson(s));
  }));

  app.put('/api/settings', route(async (req, res) => {
    const b = req.body || {};
    const data = {
      shopName: text(b.shopName, 80), currencyCode: 'OMR', taxName: text(b.taxName, 20),
      decimals: 3, taxPercent: Number(b.taxPercent), tableCount: Number(b.tableCount),
      address: text(b.address, 200), phone: text(b.phone, 40), vatNumber: text(b.vatNumber, 40), receiptFooter: text(b.receiptFooter, 200),
    };
    if (!data.shopName) throw new BadRequest('Shop name is required.');
    // A request without a logo leaves the saved one alone; an empty one removes it.
    if (b.logo !== undefined) {
      const logo = String(b.logo || '');
      if (logo && !(logo.length <= 90000 && /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+=*$/.test(logo))) throw new BadRequest('Choose a smaller PNG or JPG logo.');
      data.logo = logo;
    }
    if (!(data.taxPercent >= 0 && data.taxPercent <= 100)) throw new BadRequest('Tax must be between 0 and 100.');
    if (!Number.isInteger(data.tableCount) || data.tableCount < 1 || data.tableCount > 200) throw new BadRequest('Tables must be between 1 and 200.');
    if (data.taxPercent > 0 && !data.taxName) throw new BadRequest('Enter a tax name (for example VAT).');
    res.json(settingsJson(await prisma.setting.update({ where: { id: 1 }, data })));
  }));

  // ---- Sales report: billed orders paid inside the range ----
  // from / to are instants (the screen sends local midnight); tz is the screen's getTimezoneOffset().
  app.get('/api/reports/sales', route(async (req, res) => {
    const from = new Date(String(req.query.from));
    const to = new Date(String(req.query.to));
    if (Number.isNaN(+from) || Number.isNaN(+to) || to <= from) throw new BadRequest('Choose a valid date range.');
    if (to - from > 366 * DAY) throw new BadRequest('Choose a range of up to one year.');
    const tz = Math.max(-840, Math.min(840, Number(req.query.tz) || 0));
    const day = (d) => new Date(d.getTime() - tz * 60_000).toISOString().slice(0, 10);

    const [setting, orders] = await Promise.all([
      prisma.setting.findUnique({ where: { id: 1 } }),
      prisma.order.findMany({
        where: { paymentMethod: { not: null }, status: { not: 'CANCELLED' }, paidAt: { gte: from, lt: to } },
        include: { lines: true }, orderBy: { paidAt: 'asc' },
      }),
    ]);
    if (!setting) throw new BadRequest('No data yet. Run "npm run seed" in the backend folder.');

    const group = (rows, keyOf) => {
      const map = new Map();
      for (const o of rows) {
        const key = keyOf(o);
        const g = map.get(key) || { key, bills: 0, amount: 0 };
        g.bills += 1; g.amount += Number(o.total);
        map.set(key, g);
      }
      return [...map.values()].map((g) => ({ ...g, amount: round(g.amount) })).sort((a, b) => b.amount - a.amount);
    };

    const daily = new Map();
    for (let t = from.getTime(); t < to.getTime(); t += DAY) daily.set(day(new Date(t)), { date: day(new Date(t)), bills: 0, amount: 0 });
    for (const o of orders) {
      const d = daily.get(day(o.paidAt));
      if (d) { d.bills += 1; d.amount += Number(o.total); }
    }

    const products = new Map();
    for (const o of orders) for (const l of o.lines) {
      const p = products.get(l.name) || { name: l.name, qty: 0, amount: 0 };
      p.qty += l.qty; p.amount += l.qty * Number(l.unitPrice);
      products.set(l.name, p);
    }

    const sum = (key) => round(orders.reduce((t, o) => t + Number(o[key]), 0));
    const sales = sum('total');
    res.json({
      currencyCode: setting.currencyCode, decimals: setting.decimals, taxName: setting.taxName,
      totals: {
        bills: orders.length, sales, average: orders.length ? round(sales / orders.length) : 0,
        tax: sum('tax'), discount: sum('discount'),
        creditOutstanding: round(orders.filter((o) => o.paymentMethod === 'credit').reduce((t, o) => t + Number(o.total), 0)),
      },
      byPayment: paymentGroups(orders),
      byType: group(orders, (o) => o.type),
      daily: [...daily.values()].map((d) => ({ ...d, amount: round(d.amount) })),
      topProducts: [...products.values()].map((p) => ({ ...p, amount: round(p.amount) })).sort((a, b) => b.amount - a.amount).slice(0, 10),
    });
  }));
  // ---- Home page: today's numbers, the live shop status and the charts. Needs dashboard.view (set in app.js). ----
  // days = 7 or 30 for the charts; tz is the screen's getTimezoneOffset().
  app.get('/api/dashboard', route(async (req, res) => {
    const days = Number(req.query.days) === 30 ? 30 : 7;
    const tz = Math.max(-840, Math.min(840, Number(req.query.tz) || 0));
    const day = (d) => new Date(d.getTime() - tz * 60_000).toISOString().slice(0, 10);
    const now = new Date();
    const todayKey = day(now);
    const startToday = new Date(Date.parse(`${todayKey}T00:00:00.000Z`) + tz * 60_000);
    const from = new Date(startToday.getTime() - (days - 1) * DAY);
    const to = new Date(startToday.getTime() + DAY);
    const yesterdayKey = day(new Date(startToday.getTime() - DAY));

    const [setting, orders, products, kitchen, unpaid, credit, ingredientsOut] = await Promise.all([
      prisma.setting.findUnique({ where: { id: 1 } }),
      prisma.order.findMany({
        where: { paymentMethod: { not: null }, status: { not: 'CANCELLED' }, paidAt: { gte: from, lt: to } },
        include: { lines: true }, orderBy: { paidAt: 'asc' },
      }),
      prisma.product.findMany({ select: { id: true, category: { select: { name: true } } } }),
      prisma.order.count({ where: { status: { in: ['NEW', 'IN_PREPARATION'] } } }),
      prisma.order.findMany({ where: { paymentMethod: null, status: { notIn: ['HELD', 'CANCELLED'] } }, select: { tableNo: true } }),
      prisma.order.aggregate({ where: { paymentMethod: 'credit', status: { not: 'CANCELLED' } }, _sum: { total: true } }),
      prisma.ingredient.count({ where: { isActive: false } }),
    ]);
    if (!setting) throw new BadRequest('No data yet. Run "npm run seed" in the backend folder.');

    const daily = new Map();
    for (let i = 0; i < days; i += 1) { const k = day(new Date(from.getTime() + i * DAY)); daily.set(k, { date: k, bills: 0, amount: 0 }); }
    const categoryOf = new Map(products.map((p) => [p.id, p.category.name]));
    const tally = (map, key, amount, bills = 0) => { const g = map.get(key) || { key, amount: 0, bills: 0 }; g.amount += amount; g.bills += bills; map.set(key, g); };
    const byPayment = new Map(); const byCategory = new Map(); const byProduct = new Map();
    let todaySales = 0; let todayBills = 0; let yesterdaySales = 0;
    for (const o of orders) {
      const k = day(o.paidAt); const total = Number(o.total);
      const d = daily.get(k); if (d) { d.bills += 1; d.amount += total; }
      if (k === todayKey) { todaySales += total; todayBills += 1; }
      if (k === yesterdayKey) yesterdaySales += total;
      for (const p of paymentParts(o)) tally(byPayment, p.method, p.amount, 1);
      for (const l of o.lines) {
        const amount = l.qty * Number(l.unitPrice);
        tally(byCategory, categoryOf.get(l.productId) || 'Other', amount);
        const p = byProduct.get(l.name) || { name: l.name, qty: 0, amount: 0 };
        p.qty += l.qty; p.amount += amount; byProduct.set(l.name, p);
      }
    }
    const list = (map) => [...map.values()].map((g) => ({ ...g, amount: round(g.amount) })).sort((a, b) => b.amount - a.amount);
    res.json({
      currencyCode: setting.currencyCode, decimals: setting.decimals, days,
      today: { sales: round(todaySales), bills: todayBills, average: todayBills ? round(todaySales / todayBills) : 0, yesterdaySales: round(yesterdaySales) },
      live: {
        kitchen, unpaid: unpaid.length, tablesInUse: new Set(unpaid.map((o) => o.tableNo).filter(Boolean)).size,
        tableCount: setting.tableCount, ingredientsOut,
      },
      creditOutstanding: round(Number(credit._sum.total || 0)),
      daily: [...daily.values()].map((d) => ({ ...d, amount: round(d.amount) })),
      byPayment: list(byPayment), byCategory: list(byCategory),
      topProducts: [...byProduct.values()].map((p) => ({ ...p, amount: round(p.amount) })).sort((a, b) => b.amount - a.amount).slice(0, 6),
    });
  }));
}
