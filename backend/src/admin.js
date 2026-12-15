import bcrypt from 'bcryptjs';
import { onlyRoles, userJson } from './auth.js';
import { BadRequest } from './errors.js';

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
});

const duplicate = (what) => (error) => {
  if (error.code === 'P2002') throw new BadRequest(`Another ${what} already uses this ${(error.meta?.target || []).includes('barcode') ? 'barcode' : (error.meta?.target || []).includes('sku') ? 'code' : 'name'}.`);
  throw error;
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

  app.put('/api/customers/:id', onlyRoles('ADMIN', 'MANAGER'), route(async (req, res) => {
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
  const ROLES = ['ADMIN', 'MANAGER', 'CASHIER'];
  const userRow = (u) => ({ ...userJson(u), isActive: u.isActive, createdAt: u.createdAt });

  app.get('/api/users', route(async (req, res) => {
    res.json((await prisma.user.findMany({ orderBy: [{ isActive: 'desc' }, { username: 'asc' }] })).map(userRow));
  }));

  app.post('/api/users', route(async (req, res) => {
    const username = text(req.body?.username, 40).toLowerCase();
    const name = text(req.body?.name, 60);
    const role = req.body?.role;
    const password = String(req.body?.password || '');
    if (!/^[a-z0-9._-]{3,40}$/.test(username)) throw new BadRequest('Username: 3 to 40 letters, numbers, dot, dash or underscore.');
    if (!name) throw new BadRequest('Enter the full name.');
    if (!ROLES.includes(role)) throw new BadRequest('Choose a role.');
    if (password.length < 6) throw new BadRequest('Password must be at least 6 characters.');
    const row = await prisma.user.create({ data: { username, name, role, passwordHash: await bcrypt.hash(password, 10) } }).catch((error) => {
      if (error.code === 'P2002') throw new BadRequest('This username is already taken.');
      throw error;
    });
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
    if (password) data.passwordHash = await bcrypt.hash(password, 10);
    const row = await prisma.user.update({ where: { id }, data }).catch((error) => {
      if (error.code === 'P2025') throw new BadRequest('User not found.');
      throw error;
    });
    res.json(userRow(row));
  }));

  // ---- Categories ----
  app.get('/api/categories', route(async (req, res) => {
    const rows = await prisma.category.findMany({ orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }], include: { _count: { select: { products: true } } } });
    res.json(rows.map((c) => ({ id: c.id, name: c.name, sortOrder: c.sortOrder, isActive: c.isActive, products: c._count.products })));
  }));

  const categoryData = (body = {}) => {
    const name = text(body.name, 60);
    if (!name) throw new BadRequest('Enter a category name.');
    const sortOrder = Number.isInteger(Number(body.sortOrder)) ? Number(body.sortOrder) : 0;
    return { name, sortOrder, isActive: body.isActive !== false };
  };

  app.post('/api/categories', route(async (req, res) => {
    const data = categoryData(req.body);
    if (req.body?.sortOrder === undefined) data.sortOrder = ((await prisma.category.aggregate({ _max: { sortOrder: true } }))._max.sortOrder ?? 0) + 1;
    const row = await prisma.category.create({ data }).catch(duplicate('category'));
    res.status(201).json({ id: row.id, name: row.name, sortOrder: row.sortOrder, isActive: row.isActive, products: 0 });
  }));

  app.put('/api/categories/:id', route(async (req, res) => {
    const row = await prisma.category.update({ where: { id: Number(req.params.id) || 0 }, data: categoryData(req.body) }).catch(duplicate('category'));
    res.json({ id: row.id, name: row.name, sortOrder: row.sortOrder, isActive: row.isActive });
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
      shopName: text(b.shopName, 80), currencyCode: text(b.currencyCode, 5).toUpperCase(), taxName: text(b.taxName, 20),
      decimals: Number(b.decimals), taxPercent: Number(b.taxPercent), tableCount: Number(b.tableCount),
    };
    if (!data.shopName || !data.currencyCode) throw new BadRequest('Shop name and currency code are required.');
    if (!Number.isInteger(data.decimals) || data.decimals < 0 || data.decimals > 3) throw new BadRequest('Decimals must be 0, 1, 2 or 3.');
    if (!(data.taxPercent >= 0 && data.taxPercent <= 100)) throw new BadRequest('Tax must be between 0 and 100.');
    if (!Number.isInteger(data.tableCount) || data.tableCount < 1 || data.tableCount > 200) throw new BadRequest('Tables must be between 1 and 200.');
    if (data.taxPercent > 0 && !data.taxName) throw new BadRequest('Enter a tax name (for example GST or VAT).');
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
      byPayment: group(orders, (o) => o.paymentMethod),
      byType: group(orders, (o) => o.type),
      daily: [...daily.values()].map((d) => ({ ...d, amount: round(d.amount) })),
      topProducts: [...products.values()].map((p) => ({ ...p, amount: round(p.amount) })).sort((a, b) => b.amount - a.amount).slice(0, 10),
    });
  }));
}
