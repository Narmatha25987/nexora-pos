import { canMove, cartTotals, checkPayment, customize } from '../../shared/pricing.js';
import { adminRoutes } from './admin.js';
import { peopleRoutes } from './people.js';
import { adminMayEdit, authRoutes, managersMayEdit, onlyRoles } from './auth.js';
import { BadRequest, Forbidden, Unauthorized } from './errors.js';
import { mastersRoutes } from './masters.js';


const recipeItem = (r) => ({
  id: r.id, name: r.ingredient.name, unit: r.ingredient.unit,
  standardQty: Number(r.standardQty), minQty: Number(r.minQty), maxQty: Number(r.maxQty),
  stepQty: Number(r.stepQty), stepPrice: Number(r.stepPrice), available: r.ingredient.isActive !== false,
});
const withRecipe = { recipe: { orderBy: { sortOrder: 'asc' }, include: { ingredient: true } } };

const orderJson = (o) => ({
  id: o.id, number: 1000 + o.id, type: o.type, tableNo: o.tableNo, status: o.status, note: o.note,
  customerId: o.customerId ?? null, customerName: o.customerName || '',
  createdAt: o.createdAt, discountPercent: Number(o.discountPercent),
  payment: o.paymentMethod ? {
    method: o.paymentMethod, received: Number(o.receivedAmount), change: Number(o.changeAmount),
    reference: o.paymentReference || '', paidAt: o.paidAt,
  } : null,
  totals: { subtotal: Number(o.subtotal), discount: Number(o.discount), tax: Number(o.tax), total: Number(o.total) },
  lines: o.lines.map((l) => ({
    id: l.id, productId: l.productId, name: l.name, qty: l.qty, basePrice: Number(l.basePrice),
    unitPrice: Number(l.unitPrice), changes: l.customization, instructions: l.instructions || '',
  })),
});

export function createApp(prisma, { express, cors, jwtSecret }) {
  if (!jwtSecret) throw new Error('JWT_SECRET is not set.');
  const app = express();
  app.use(cors({ origin: /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/ }));
  app.use(express.json());
  const route = (fn) => (req, res, next) => fn(req, res, next).catch(next);
  authRoutes(app, prisma, route, jwtSecret);
  app.use(['/api/ingredients', '/api/recipes', '/api/products', '/api/categories'], managersMayEdit());
  app.use('/api/settings', adminMayEdit());
  app.use('/api/reports', onlyRoles('ADMIN', 'MANAGER', 'CASHIER'));
  app.use('/api/users', onlyRoles('ADMIN'));
  const settings = async () => {
    const s = await prisma.setting.findUnique({ where: { id: 1 } });
    if (!s) throw new BadRequest('No data yet. Run "npm run seed" in the backend folder.');
    return { ...s, taxPercent: Number(s.taxPercent) };
  };

  app.get('/api/menu', route(async (req, res) => {
    const [setting, categories] = await Promise.all([
      settings(),
      prisma.category.findMany({
        where: { isActive: true },
        orderBy: { sortOrder: 'asc' },
        include: { products: { where: { isActive: true }, orderBy: { sortOrder: 'asc' }, include: withRecipe } },
      }),
    ]);
    res.json({
      settings: setting,
      categories: categories.map((c) => ({
        id: c.id,
        name: c.name,
        products: c.products.map((p) => ({
          id: p.id, sku: p.sku, barcode: p.barcode, name: p.name, price: Number(p.price), imageUrl: p.imageUrl,
          recipe: p.recipe.map(recipeItem),
        })),
      })),
    });
  }));

  // Prices are always recalculated here: the screen's amounts are never trusted.
  app.post('/api/orders', route(async (req, res) => {
    const { lines, type, tableNo, note, discountPercent = 0, customerId, hold, heldId, amendId } = req.body || {};
    if (amendId && (hold || heldId)) throw new BadRequest('A sent order cannot be put on hold.');
    const orderType = type === 'TAKEAWAY' ? 'TAKEAWAY' : 'DINE_IN';
    const table = orderType === 'DINE_IN' ? String(tableNo || '').slice(0, 20) : '';
    if (!hold && orderType === 'DINE_IN' && !table) throw new BadRequest('Choose a table first.');
    if (!Array.isArray(lines) || lines.length === 0) throw new BadRequest('The order is empty.');
    const { decimals, taxPercent } = await settings();
    const products = await prisma.product.findMany({
      where: { id: { in: lines.map((l) => Number(l.productId) || 0) }, isActive: true },
      include: withRecipe,
    });
    const rows = lines.map((l) => {
      const product = products.find((p) => p.id === Number(l.productId));
      if (!product) throw new BadRequest('A product in this order is no longer available.');
      const qty = Number(l.qty);
      if (!Number.isInteger(qty) || qty < 1 || qty > 999) throw new BadRequest(`${product.name}: wrong quantity.`);
      let result;
      try {
        result = customize(Number(product.price), product.recipe.map(recipeItem), l.quantities, decimals);
      } catch (error) {
        throw new BadRequest(`${product.name} - ${error.message}`);
      }
      return {
        productId: product.id, name: product.name, qty, basePrice: product.price, unitPrice: result.unitPrice,
        customization: result.changes, instructions: String(l.instructions || '').slice(0, 300) || null,
      };
    });
    const pct = Math.min(100, Math.max(0, Number(discountPercent) || 0));
    const totals = cartTotals(rows, pct, taxPercent, decimals);
    const customer = customerId ? await prisma.customer.findUnique({ where: { id: Number(customerId) || 0 } }) : null;
    if (customerId && !customer) throw new BadRequest('That customer no longer exists.');
    const data = {
      type: orderType, tableNo: table || null, status: hold ? 'HELD' : 'NEW',
      note: String(note || '').slice(0, 300) || null, discountPercent: pct, ...totals,
      customerId: customer?.id ?? null, customerName: customer?.name ?? null,
    };

    let order;
    if (heldId || amendId) {
      // Replace a held order, or a sent order that is not billed yet. The condition stops two screens clashing.
      const id = Number(amendId || heldId) || 0;
      const where = amendId ? { id, status: { in: ['NEW', 'IN_PREPARATION'] }, paymentMethod: null } : { id, status: 'HELD' };
      order = await prisma.$transaction(async (tx) => {
        const claimed = await tx.order.updateMany({ where, data: amendId ? data : { ...data, createdAt: new Date() } });
        if (claimed.count === 0) throw new BadRequest(amendId ? 'This order can no longer be changed (ready, billed or cancelled).' : 'This held order was already sent or cancelled.');
        await tx.orderLine.deleteMany({ where: { orderId: id } });
        await tx.orderLine.createMany({ data: rows.map((row) => ({ ...row, orderId: id })) });
        return tx.order.findUnique({ where: { id }, include: { lines: true } });
      });
    } else {
      order = await prisma.order.create({ data: { ...data, lines: { create: rows } }, include: { lines: true } });
    }
    res.status(201).json(orderJson(order));
  }));

  app.get('/api/customers', route(async (req, res) => {
    const term = String(req.query.search || '').trim();
    res.json(await prisma.customer.findMany({
      where: term ? { OR: [{ name: { contains: term, mode: 'insensitive' } }, { mobile: { contains: term } }] } : {},
      orderBy: { name: 'asc' }, take: 20, select: { id: true, name: true, mobile: true },
    }));
  }));

  app.post('/api/customers', route(async (req, res) => {
    const name = String(req.body?.name || '').trim().slice(0, 80);
    const mobile = String(req.body?.mobile || '').replace(/[\s-]/g, '');
    if (!name || !/^\+?\d{8,15}$/.test(mobile)) throw new BadRequest('Enter a name and a mobile number (8 to 15 digits).');
    try {
      const { id } = await prisma.customer.create({ data: { name, mobile } });
      res.status(201).json({ id, name, mobile });
    } catch (error) {
      if (error.code === 'P2002') throw new BadRequest('This mobile number is already saved. Search for it instead.');
      throw error;
    }
  }));

  app.get('/api/orders', route(async (req, res) => {
    const orders = await prisma.order.findMany({ orderBy: { id: 'desc' }, take: 200, include: { lines: true } });
    res.json(orders.map(orderJson));
  }));

  app.patch('/api/orders/:id/status', route(async (req, res) => {
    const id = Number(req.params.id) || 0;
    const to = req.body?.status;
    const order = await prisma.order.findUnique({ where: { id } });
    if (!order) throw new BadRequest('Order not found.');
    if (!canMove(order.status, to)) throw new BadRequest('This order cannot move to that status.');
    if (to === 'CANCELLED' && order.paymentMethod) throw new BadRequest('A billed order cannot be cancelled.');
    const updated = await prisma.order.update({ where: { id }, data: { status: to }, include: { lines: true } });
    res.json(orderJson(updated));
  }));

  app.post('/api/orders/:id/payment', route(async (req, res) => {
    const id = Number(req.params.id) || 0;
    const { method, received, reference, customerId } = req.body || {};
    const order = await prisma.order.findUnique({ where: { id } });
    if (!order || ['HELD', 'CANCELLED'].includes(order.status)) throw new BadRequest('This order cannot be billed.');
    if (order.paymentMethod && (order.paymentMethod !== 'credit' || method === 'credit')) throw new BadRequest('This order is already billed.');
    const { decimals } = await settings();
    let amounts;
    try {
      amounts = checkPayment(Number(order.total), method, received, decimals);
    } catch (error) {
      throw new BadRequest(error.message);
    }
    const data = {
      paymentMethod: method, receivedAmount: amounts.received, changeAmount: amounts.change,
      paymentReference: String(reference || '').trim().slice(0, 120) || null, paidAt: new Date(),
    };
    if (method === 'credit' && !order.customerId) {
      const customer = await prisma.customer.findUnique({ where: { id: Number(customerId) || 0 } });
      if (!customer) throw new BadRequest('Add a customer before giving credit.');
      Object.assign(data, { customerId: customer.id, customerName: customer.name });
    }
    // The old value is part of the condition, so two tills cannot bill the same order twice.
    const done = await prisma.order.updateMany({ where: { id, paymentMethod: order.paymentMethod ?? null }, data });
    if (done.count === 0) throw new BadRequest('This order was just billed on another screen.');
    res.json(orderJson(await prisma.order.findUnique({ where: { id }, include: { lines: true } })));
  }));

  mastersRoutes(app, prisma, route);
  adminRoutes(app, prisma, route);
  peopleRoutes(app, prisma, route);

  app.use((error, req, res, next) => {
    if (error instanceof BadRequest) return res.status(400).json({ error: error.message });
    if (error instanceof Unauthorized) return res.status(401).json({ error: error.message });
    if (error instanceof Forbidden) return res.status(403).json({ error: error.message });
    console.error(error);
    res.status(500).json({ error: 'Server error. Check the backend window.' });
  });
  return app;
}
