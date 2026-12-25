import { canMove, cartTotals, checkPayment, checkSplit, priceItem } from '../../shared/pricing.js';
import { adminRoutes } from './admin.js';
import { peopleRoutes } from './people.js';
import { authRoutes } from './auth.js';
import { audit, needs, needsAny, roleRoutes, writesNeed, writesNeedAny } from './permissions.js';
import { BadRequest, Forbidden, Unauthorized } from './errors.js';
import { mastersRoutes } from './masters.js';
import { phase2Routes } from './phase2.js';
import { inventoryRoutes } from './inventory.js';
import { purchaseRoutes } from './purchase.js';
import { kitchenRoutes } from './kitchen.js';
import { payrollRoutes } from './payroll.js';
import { discountRoutes } from './discounts.js';
import { consumeForOrder } from './stockSale.js';
import { approvalChecker, shiftForPayment, shiftRoutes } from './shifts.js';
import { offerRoutes, postLoyalty, programJson, quoteOffers, redemptionPreview } from './offers.js';


const recipeItem = (r) => ({
  id: r.id, name: r.ingredient.name, unit: r.ingredient.unit,
  standardQty: Number(r.standardQty), minQty: Number(r.minQty), maxQty: Number(r.maxQty),
  stepQty: Number(r.stepQty), stepPrice: Number(r.stepPrice), available: r.ingredient.isActive !== false,
});
const withRecipe = {
  recipe: { orderBy: { sortOrder: 'asc' }, include: { ingredient: true } },
  modifierGroups: { include: { group: { include: { options: { orderBy: { sortOrder: 'asc' } } } } } },
};
// The active modifier groups of a product, each with its active options.
const modifierGroupsOf = (p) => (p.modifierGroups || []).map((link) => link.group)
  .filter((g) => g.isActive !== false)
  .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
  .map((g) => ({ id: g.id, name: g.name, required: g.required, multiple: g.multiple, maxSelect: g.maxSelect, options: g.options.filter((o) => o.isActive !== false).map((o) => ({ id: o.id, name: o.name, price: Number(o.price) })) }))
  .filter((g) => g.options.length > 0);

const orderJson = (o) => ({
  id: o.id, number: 1000 + o.id, type: o.type, tableNo: o.tableNo, status: o.status, note: o.note,
  customerId: o.customerId ?? null, customerName: o.customerName || '',
  createdByName: o.createdByName || '', paidByName: o.paidByName || '', discountApprovedBy: o.discountApprovedByName || '',
  cancelReason: o.cancelReason || '', cancelledByName: o.cancelledByName || '', refundedAt: o.refundedAt || null, refundReason: o.refundReason || '', refundedByName: o.refundedByName || '',
  createdAt: o.createdAt, discountPercent: Number(o.discountPercent), discountPresetId: o.discountPresetId ?? null, discountAmount: Number(o.discountAmount || 0), discountReason: o.discountReason || '',
  payment: o.paymentMethod ? {
    method: o.paymentMethod, received: Number(o.receivedAmount), change: Number(o.changeAmount),
    reference: o.paymentReference || '', paidAt: o.paidAt, splits: Array.isArray(o.paymentSplits) ? o.paymentSplits : null,
  } : null,
  totals: {
    subtotal: Number(o.subtotal), discount: Number(o.discount), tax: Number(o.tax), total: Number(o.total),
    promoDiscount: Number(o.promoDiscount), pointsDiscount: Number(o.pointsDiscount),
  },
  promos: o.promoDetails || [], couponCode: o.couponCode || '', pointsRedeemed: o.pointsRedeemed, pointsEarned: o.pointsEarned,
  lines: o.lines.map((l) => ({
    id: l.id, productId: l.productId, name: l.name, qty: l.qty, basePrice: Number(l.basePrice),
    unitPrice: Number(l.unitPrice), changes: l.customization, instructions: l.instructions || '', isFree: l.isFree,
  })),
});

export function createApp(prisma, { express, cors, jwtSecret }) {
  if (!jwtSecret) throw new Error('JWT_SECRET is not set.');
  const app = express();
  app.use(cors({ origin: /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/ }));
  app.use(express.json());
  const route = (fn) => (req, res, next) => fn(req, res, next).catch(next);
  const approval = approvalChecker(jwtSecret);
  authRoutes(app, prisma, route, jwtSecret);
  // Page and action permissions (shared/permissions.js). Reading the master lists stays open to every logged-in user because
  // the POS and several screens use them for pick lists; changing them needs the permission.
  app.use('/api/ingredients', writesNeed('ingredients.edit'));
  app.use('/api/recipes', writesNeed('recipes.edit'));
  app.use('/api/products', writesNeed('products.edit'));
  app.use('/api/categories', writesNeedAny('categories.edit', 'products.edit'));
  app.use('/api/outlets', writesNeed('outlets.edit'));
  app.use('/api/units', writesNeed('uom.edit'));
  app.use('/api/suppliers', writesNeed('suppliers.edit'));
  app.use('/api/modifier-groups', writesNeed('modifiers.edit'));
  app.use('/api/settings', writesNeed('settings.edit'));
  app.use('/api/reports', needs('reports.view'));
  app.use('/api/dashboard', needs('dashboard.view'));
  app.use('/api/users', needs('users.view'), writesNeed('users.edit'));
  app.use('/api/customers/summary', needs('customers.view'));
  app.use('/api/customers/all', needs('customers.view'));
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
    // The POS shows main categories; the products of an active subcategory are listed under its main category.
    const top = categories.filter((c) => !c.parentId);
    const productJson = (p) => ({
      id: p.id, sku: p.sku, barcode: p.barcode, name: p.name, price: Number(p.price), imageUrl: p.imageUrl,
      isSoldOut: Boolean(p.isSoldOut), recipe: p.recipe.map(recipeItem), modifierGroups: modifierGroupsOf(p),
    });
    res.json({
      settings: setting,
      categories: top.map((c) => ({
        id: c.id,
        name: c.name,
        products: [...c.products, ...categories.filter((k) => k.parentId === c.id).flatMap((k) => k.products)].map(productJson),
      })),
    });
  }));

  // Prices are always recalculated here: the screen's amounts are never trusted.
  app.post('/api/orders', needs('orders.create'), route(async (req, res) => {
    const { lines, type, tableNo, note, discountPercent = 0, discountPresetId, discountAmount = 0, customerId, hold, heldId, amendId, couponCode, approvalToken } = req.body || {};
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
    // A sold-out product cannot be added. A sent order being changed keeps what it already had.
    const outNow = products.filter((p) => p.isSoldOut);
    if (outNow.length) {
      const before = amendId ? (await prisma.order.findUnique({ where: { id: Number(amendId) || 0 }, include: { lines: true } }))?.lines || [] : [];
      const count = (list, id) => list.filter((l) => !l.isFree && Number(l.productId) === id).reduce((sum, l) => sum + Number(l.qty), 0);
      const added = outNow.find((p) => count(lines.map((l) => ({ ...l, isFree: false })), p.id) > count(before, p.id));
      if (added) throw new BadRequest(`${added.name} is sold out.`);
    }
    const rows = lines.map((l) => {
      const product = products.find((p) => p.id === Number(l.productId));
      if (!product) throw new BadRequest('A product in this order is no longer available.');
      const qty = Number(l.qty);
      if (!Number.isInteger(qty) || qty < 1 || qty > 999) throw new BadRequest(`${product.name}: wrong quantity.`);
      let result;
      try {
        result = priceItem({ price: Number(product.price), recipe: product.recipe.map(recipeItem), modifierGroups: modifierGroupsOf(product) }, l.quantities, l.modifierIds, decimals);
      } catch (error) {
        throw new BadRequest(`${product.name} - ${error.message}`);
      }
      return {
        productId: product.id, name: product.name, qty, basePrice: product.price, unitPrice: result.unitPrice,
        customization: result.changes, instructions: String(l.instructions || '').slice(0, 300) || null,
      };
    });
    // Offers (promotions) only discount the menu price. A Buy X Get Y gift is added as a free line.
    const offers = await quoteOffers(prisma, {
      rows: rows.map((r) => ({ productId: r.productId, qty: r.qty, basePrice: Number(r.basePrice), unitPrice: r.unitPrice })),
      couponCode, decimals,
    });
    for (const f of offers.freeItems) {
      rows.push({ productId: f.productId, name: f.product.name, qty: f.qty, basePrice: f.product.price, unitPrice: 0, customization: [], instructions: null, isFree: true });
    }
    // A preset sets the percentage on the server, so the screen cannot ask for a different one under a preset's name.
    let pct = Math.min(100, Math.max(0, Number(discountPercent) || 0));
    let preset = null;
    if (discountPresetId) {
      preset = await prisma.discountPreset.findUnique({ where: { id: Number(discountPresetId) || 0 } });
      if (!preset || !preset.isActive) throw new BadRequest('That discount is no longer available. Choose another one.');
      pct = Number(preset.percent);
    }
    // A fixed amount is used only when no percentage or preset is chosen.
    const amountOff = pct > 0 ? 0 : Math.round(Math.min(1_000_000, Math.max(0, Number(discountAmount) || 0)) * 1000) / 1000;
    if ((pct > 0 || amountOff > 0) && !req.permissions.has('orders.discount')) throw new Forbidden('You do not have permission to give a discount.');
    // A manager's PIN approves a discount given by a cashier (a manager needs none).
    const discountApprover = pct > 0 || amountOff > 0 ? approval(req, 'discount', approvalToken) : { name: null };
    const { subtotal, discount, tax, total } = cartTotals(rows, pct, taxPercent, decimals, { promo: offers.promoDiscount, amount: amountOff });
    const customer = customerId ? await prisma.customer.findUnique({ where: { id: Number(customerId) || 0 } }) : null;
    if (customerId && !customer) throw new BadRequest('That customer no longer exists.');
    const data = {
      type: orderType, tableNo: table || null, status: hold ? 'HELD' : 'NEW',
      note: String(note || '').slice(0, 300) || null, discountPercent: pct, discountPresetId: preset && pct > 0 ? preset.id : null, discountReason: preset && pct > 0 ? preset.name : null, discountAmount: amountOff, discountApprovedByName: discountApprover.name, subtotal, discount, tax, total,
      promoDiscount: offers.promoDiscount, promoDetails: offers.applied, couponCode: String(couponCode || '').trim().toUpperCase().slice(0, 30) || null,
      customerId: customer?.id ?? null, customerName: customer?.name ?? null,
    };
    const who = { createdById: req.user.id, createdByName: req.user.name };
    const outletId = req.user.outletId ?? (await prisma.outlet.findFirst({ where: { isMain: true }, select: { id: true } }))?.id ?? null;

    let order;
    if (heldId || amendId) {
      // Replace a held order, or a sent order that is not billed yet. The condition stops two screens clashing.
      const id = Number(amendId || heldId) || 0;
      // amendTotal is the bill the screen started from: if another screen merged items in since, saving would drop them.
      const unchanged = req.body.amendTotal === undefined ? {} : { total: Number(req.body.amendTotal) };
      const where = amendId ? { id, status: { in: ['NEW', 'IN_PREPARATION'] }, paymentMethod: null, ...unchanged } : { id, status: 'HELD' };
      order = await prisma.$transaction(async (tx) => {
        const claimed = await tx.order.updateMany({ where, data: amendId ? data : { ...data, createdAt: new Date() } });
        if (claimed.count === 0) throw new BadRequest(amendId ? 'This order can no longer be changed (ready, billed or cancelled).' : 'This held order was already sent or cancelled.');
        await tx.orderLine.deleteMany({ where: { orderId: id } });
        await tx.orderLine.createMany({ data: rows.map((row) => ({ ...row, orderId: id })) });
        return tx.order.findUnique({ where: { id }, include: { lines: true } });
      });
    } else {
      order = await prisma.order.create({ data: { ...data, ...who, outletId, lines: { create: rows } }, include: { lines: true } });
    }
    res.status(201).json(orderJson(order));
  }));

  app.get('/api/customers', needsAny('orders.create', 'customers.view'), route(async (req, res) => {
    const term = String(req.query.search || '').trim();
    res.json(await prisma.customer.findMany({
      where: term ? { OR: [{ name: { contains: term, mode: 'insensitive' } }, { mobile: { contains: term } }] } : {},
      orderBy: { name: 'asc' }, take: 20, select: { id: true, name: true, mobile: true, loyaltyPoints: true },
    }));
  }));

  app.post('/api/customers', needsAny('orders.create', 'customers.edit'), route(async (req, res) => {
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

  app.get('/api/orders', needsAny('pos.view', 'orders.view', 'tables.view', 'kds.view'), route(async (req, res) => {
    const orders = await prisma.order.findMany({ orderBy: { id: 'desc' }, take: 200, include: { lines: true } });
    res.json(orders.map(orderJson));
  }));

  const busy = (o) => ['HELD', 'NEW', 'IN_PREPARATION', 'READY'].includes(o.status) || (o.status === 'COMPLETED' && !o.paymentMethod);
  const tablePair = async (body) => {
    const { tableCount } = await settings();
    const from = String(body?.from || '');
    const to = String(body?.to || '');
    const valid = (n) => /^[1-9]\d*$/.test(n) && Number(n) <= tableCount;
    if (!valid(from) || !valid(to) || from === to) throw new BadRequest('Choose a different table.');
    return { from, to };
  };

  // Guests change tables: every order that keeps the old table busy goes with them, paid or not, so food reaches them.
  app.post('/api/tables/move', needs('orders.create'), route(async (req, res) => {
    const { from, to } = await tablePair(req.body);
    const moved = await prisma.$transaction(async (tx) => {
      const at = async (tableNo) => (await tx.order.findMany({ where: { type: 'DINE_IN', tableNo } })).filter(busy);
      if ((await at(to)).length) throw new BadRequest(`Table ${to} is busy. Choose a free table.`);
      const orders = await at(from);
      if (!orders.length) throw new BadRequest(`Table ${from} has no open orders.`);
      for (const o of orders) await tx.order.update({ where: { id: o.id }, data: { tableNo: to } });
      return orders;
    });
    await audit(prisma, req, { action: 'TABLE_MOVED', entity: 'Order', entityId: moved[0].id, details: { from, to, orders: moved.map((o) => 1000 + o.id) } });
    res.json({ from, to, moved: moved.length });
  }));

  // Two tables become one bill: the unpaid orders of both are combined into the oldest order of the table being joined.
  // The emptied orders stay as cancelled records. Paid orders still in the kitchen only change table.
  app.post('/api/tables/merge', needs('orders.create'), route(async (req, res) => {
    const { from, to } = await tablePair(req.body);
    const { decimals, taxPercent } = await settings();
    const result = await prisma.$transaction(async (tx) => {
      const at = async (tableNo) => (await tx.order.findMany({ where: { type: 'DINE_IN', tableNo }, include: { lines: true } })).filter(busy);
      const source = await at(from);
      const dest = await at(to);
      const unpaid = (list) => list.filter((o) => !o.paymentMethod).sort((a, b) => a.id - b.id);
      for (const [number, list] of [[from, source], [to, dest]]) {
        if (!unpaid(list).length) throw new BadRequest(`Table ${number} has no unpaid order to merge.`);
      }
      const [target] = unpaid(dest);
      const others = [...unpaid(source), ...unpaid(dest).slice(1)];
      const all = [target, ...others];
      if (all.some((o) => o.status === 'HELD')) throw new BadRequest('Send or cancel the order on hold first, then merge.');
      if (all.some((o) => o.status !== target.status)) throw new BadRequest('The orders are at different stages. Merge them when they are all at the same stage.');
      // Claim every order first, so a payment or change on another screen cannot slip in between.
      for (const o of all) {
        const claimed = await tx.order.updateMany({ where: { id: o.id, status: o.status, paymentMethod: null }, data: { tableNo: to } });
        if (claimed.count === 0) throw new BadRequest('An order just changed on another screen. Try again.');
      }
      const lines = [];
      for (const o of all) lines.push(...(await tx.order.findUnique({ where: { id: o.id }, include: { lines: true } })).lines);
      const sum = (key) => Math.round(all.reduce((t, o) => t + Number(o[key] || 0), 0) * 1000) / 1000;
      const first = (key) => all.map((o) => o[key]).find((v) => v !== null && v !== undefined && v !== '') ?? null;
      // The same percentage everywhere stays a percentage; otherwise each discount is kept as the money it was worth.
      const samePct = all.every((o) => Number(o.discountPercent) === Number(target.discountPercent) && (o.discountPresetId ?? null) === (target.discountPresetId ?? null));
      const pct = samePct ? Number(target.discountPercent) : 0;
      const amount = pct > 0 ? 0 : sum('discount');
      const promo = sum('promoDiscount');
      const promos = new Map();
      for (const p of all.flatMap((o) => (Array.isArray(o.promoDetails) ? o.promoDetails : []))) {
        const had = promos.get(p.id);
        promos.set(p.id, had ? { ...had, amount: Math.round((had.amount + p.amount) * 1000) / 1000 } : p);
      }
      const totals = cartTotals(lines.map((l) => ({ unitPrice: Number(l.unitPrice), qty: l.qty })), pct, taxPercent, decimals, { promo, amount });
      const customer = all.find((o) => o.customerId);
      for (const o of others) {
        await tx.orderLine.updateMany({ where: { orderId: o.id }, data: { orderId: target.id } });
        await tx.order.update({ where: { id: o.id }, data: {
          status: 'CANCELLED', cancelReason: `Merged into #${1000 + target.id}`, cancelledByName: req.user.name,
          subtotal: 0, discount: 0, tax: 0, total: 0, discountPercent: 0, discountAmount: 0, discountPresetId: null, discountReason: null,
          promoDiscount: 0, promoDetails: [], couponCode: null,
        } });
      }
      const order = await tx.order.update({ where: { id: target.id }, include: { lines: true }, data: {
        subtotal: totals.subtotal, discount: totals.discount, tax: totals.tax, total: totals.total,
        discountPercent: pct, discountAmount: amount, discountPresetId: samePct ? target.discountPresetId ?? null : null,
        discountReason: first('discountReason'), discountApprovedByName: first('discountApprovedByName'),
        promoDiscount: promo, promoDetails: [...promos.values()], couponCode: first('couponCode'),
        customerId: customer?.customerId ?? null, customerName: customer?.customerName ?? null,
        note: [...new Set(all.map((o) => o.note).filter(Boolean))].join('; ').slice(0, 300) || null,
      } });
      for (const o of source.filter((x) => x.paymentMethod)) await tx.order.update({ where: { id: o.id }, data: { tableNo: to } });
      return { order, mergedIds: others.map((o) => o.id) };
    });
    await audit(prisma, req, { action: 'TABLES_MERGED', entity: 'Order', entityId: result.order.id, details: { from, to, merged: result.mergedIds.map((id) => 1000 + id) } });
    res.json({ order: orderJson(result.order), mergedIds: result.mergedIds });
  }));

  // Chosen items (or part of their quantity) move to a new numbered bill at the same table and kitchen stage.
  // A percentage discount applies to both bills. Fixed discounts, coupons and points cannot be shared out.
  app.post('/api/orders/:id/split', needs('orders.create'), route(async (req, res) => {
    const id = Number(req.params.id) || 0;
    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    const { decimals, taxPercent } = await settings();
    const result = await prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({ where: { id }, include: { lines: true } });
      if (!order || ['HELD', 'CANCELLED'].includes(order.status) || order.paymentMethod) throw new BadRequest('Only an unpaid order that was sent can be split.');
      if (Number(order.discountAmount || 0) > 0 || order.couponCode || order.pointsRedeemed > 0) {
        throw new BadRequest('Remove the fixed discount, coupon or loyalty points before splitting this bill.');
      }
      // Claim the order, so a payment or change on another screen cannot slip in between.
      const claimed = await tx.order.updateMany({ where: { id, status: order.status, paymentMethod: null, total: order.total }, data: { status: order.status } });
      if (claimed.count === 0) throw new BadRequest('An order just changed on another screen. Try again.');

      const wanted = new Map();
      for (const item of items) {
        const line = order.lines.find((l) => l.id === Number(item?.lineId));
        const qty = Number(item?.qty);
        if (!line || wanted.has(line.id) || !Number.isInteger(qty) || qty < 1 || qty > line.qty) throw new BadRequest('Choose the items for the new bill again.');
        wanted.set(line.id, qty);
      }
      const moved = order.lines.filter((l) => wanted.has(l.id)).map((l) => ({
        productId: l.productId, name: l.name, qty: wanted.get(l.id), basePrice: l.basePrice, unitPrice: l.unitPrice,
        customization: l.customization, instructions: l.instructions, isFree: l.isFree,
      }));
      const kept = order.lines.map((l) => ({ ...l, qty: l.qty - (wanted.get(l.id) || 0) })).filter((l) => l.qty > 0);
      if (!moved.length || !kept.length) throw new BadRequest('Each bill needs at least one item.');

      // Offers already given are shared between the two bills by the value of the items.
      const value = (lines) => lines.reduce((t, l) => t + Number(l.unitPrice) * l.qty, 0);
      const share = value(order.lines) > 0 ? value(moved) / value(order.lines) : 0;
      const round = (v) => Math.round(v * 10 ** decimals) / 10 ** decimals;
      const promo = Number(order.promoDiscount || 0);
      const movedPromo = round(promo * share);
      const promos = (Array.isArray(order.promoDetails) ? order.promoDetails : []).map((p) => ({ all: p, moved: { ...p, amount: round(p.amount * share) } }));
      const pct = Number(order.discountPercent);
      const money = (lines, promoPart) => {
        const t = cartTotals(lines.map((l) => ({ unitPrice: Number(l.unitPrice), qty: l.qty })), pct, taxPercent, decimals, { promo: promoPart });
        return { subtotal: t.subtotal, discount: t.discount, tax: t.tax, total: t.total, promoDiscount: t.promo };
      };

      for (const line of order.lines.filter((l) => wanted.has(l.id))) {
        const left = line.qty - wanted.get(line.id);
        if (left > 0) await tx.orderLine.update({ where: { id: line.id }, data: { qty: left } });
        else await tx.orderLine.deleteMany({ where: { id: { in: [line.id] } } });
      }
      const original = await tx.order.update({ where: { id }, include: { lines: true }, data: {
        ...money(kept, round(promo - movedPromo)),
        promoDetails: promos.map((p) => ({ ...p.all, amount: round(p.all.amount - p.moved.amount) })),
      } });
      // Same creation time, so the kitchen still sees how long the food has been waiting. The customer stays on the first bill.
      const created = await tx.order.create({ include: { lines: true }, data: {
        type: order.type, tableNo: order.tableNo, status: order.status, note: order.note, createdAt: order.createdAt, outletId: order.outletId ?? null,
        createdById: req.user.id, createdByName: req.user.name,
        discountPercent: pct, discountAmount: 0, discountPresetId: order.discountPresetId ?? null, discountReason: order.discountReason ?? null,
        discountApprovedByName: order.discountApprovedByName ?? null,
        ...money(moved, movedPromo), promoDetails: promos.map((p) => p.moved), couponCode: null, customerId: null, customerName: null,
        lines: { create: moved },
      } });
      return { original, created };
    });
    const { original, created } = result;
    await audit(prisma, req, { action: 'BILL_SPLIT', entity: 'Order', entityId: original.id, details: { from: 1000 + original.id, to: 1000 + created.id } });
    res.status(201).json({ order: orderJson(original), newOrder: orderJson(created) });
  }));

  app.patch('/api/orders/:id/status', needs('orders.status'), route(async (req, res) => {
    const id = Number(req.params.id) || 0;
    const to = req.body?.status;
    const order = await prisma.order.findUnique({ where: { id } });
    if (!order) throw new BadRequest('Order not found.');
    if (!canMove(order.status, to)) throw new BadRequest('This order cannot move to that status.');
    if (to === 'CANCELLED' && !req.permissions.has('orders.void')) throw new Forbidden('You do not have permission to void orders.');
    if (to === 'CANCELLED' && order.paymentMethod) throw new BadRequest('A billed order cannot be cancelled. Use Refund instead.');
    const data = { status: to };
    if (to === 'CANCELLED') {
      const reason = String(req.body?.reason || '').trim().slice(0, 200);
      if (!reason) throw new BadRequest('Write the reason for cancelling this order.');
      // A held order was never sent to the kitchen, so cancelling it needs no approval.
      const approver = order.status === 'HELD' ? { name: null } : approval(req, 'void', req.body?.approvalToken);
      Object.assign(data, { cancelReason: reason, cancelledByName: req.user.name, cancelApprovedByName: approver.name });
    }
    const updated = await prisma.order.update({ where: { id }, data, include: { lines: true } });
    res.json(orderJson(updated));
  }));

  app.post('/api/orders/:id/payment', needs('orders.pay'), route(async (req, res) => {
    const id = Number(req.params.id) || 0;
    const { method, received, reference, customerId, redeemPoints, payments } = req.body || {};
    const shift = await shiftForPayment(prisma, req);
    const order = await prisma.order.findUnique({ where: { id }, include: { lines: true } });
    if (!order || ['HELD', 'CANCELLED'].includes(order.status)) throw new BadRequest('This order cannot be billed.');
    if (order.paymentMethod && (order.paymentMethod !== 'credit' || method === 'credit')) throw new BadRequest('This order is already billed.');
    const { decimals, taxPercent } = await settings();

    // Loyalty points the customer wants to spend on this bill. They come off before tax, like any discount.
    let total = Number(order.total);
    const spend = { points: 0, amount: 0, tax: Number(order.tax) };
    const wanted = Math.floor(Number(redeemPoints) || 0);
    if (wanted > 0) {
      if (method === 'credit' || order.paymentMethod) throw new BadRequest('Points cannot be used on a credit bill.');
      if (!order.customerId) throw new BadRequest('Add a customer to use loyalty points.');
      const [customer, programs] = await Promise.all([
        prisma.customer.findUnique({ where: { id: order.customerId } }),
        prisma.loyaltyProgram.findMany({ where: { status: 'Active', allowPointsRedemption: true }, orderBy: { id: 'asc' } }),
      ]);
      const before = Math.round((Number(order.subtotal) - Number(order.promoDiscount) - Number(order.discount)) * 1000) / 1000;
      try {
        const preview = redemptionPreview(programs[0] ? programJson(programs[0]) : null, customer.loyaltyPoints, wanted, before, decimals);
        const after = cartTotals([{ unitPrice: Number(order.subtotal), qty: 1 }], Number(order.discountPercent), taxPercent, decimals, { promo: Number(order.promoDiscount), points: preview.amount, amount: Number(order.discountAmount || 0) });
        Object.assign(spend, { points: preview.points, amount: preview.amount, tax: after.tax });
        total = after.total;
      } catch (error) {
        throw new BadRequest(error.message);
      }
    }

    let amounts; let splits = null;
    try {
      if (method === 'split') {
        const r = checkSplit(total, payments, decimals);
        amounts = { received: r.received, change: r.change }; splits = r.parts;
      } else {
        amounts = checkPayment(total, method, received, decimals);
      }
    } catch (error) {
      throw new BadRequest(error.message);
    }
    const data = {
      paymentMethod: method, receivedAmount: amounts.received, changeAmount: amounts.change,
      paymentReference: (splits ? splits.map((p) => p.reference).filter(Boolean).join(', ') : String(reference || '').trim()).slice(0, 120) || null,
      ...(splits ? { paymentSplits: splits } : {}), paidAt: new Date(), shiftId: shift?.id ?? null, paidById: req.user.id, paidByName: req.user.name,
    };
    if (spend.points > 0) Object.assign(data, { total, tax: spend.tax, pointsRedeemed: spend.points, pointsDiscount: spend.amount });
    if (method === 'credit' && !order.customerId) {
      const customer = await prisma.customer.findUnique({ where: { id: Number(customerId) || 0 } });
      if (!customer) throw new BadRequest('Add a customer before giving credit.');
      Object.assign(data, { customerId: customer.id, customerName: customer.name });
    }
    // The old value is part of the condition, so two tills cannot bill the same order twice.
    // The payment, the points and the offer counts are saved together or not at all.
    const loyalty = await prisma.$transaction(async (tx) => {
      // The total must still be the one that was charged: a table merge can change it.
      const done = await tx.order.updateMany({ where: { id, paymentMethod: order.paymentMethod ?? null, status: { not: 'CANCELLED' }, total: order.total }, data });
      if (done.count === 0) throw new BadRequest('This order was just billed on another screen.');
      if (!order.paymentMethod) {
        // The ingredients of the sold items leave stock when the bill is first paid or put on credit.
        await consumeForOrder(tx, order, req.user);
        for (const promo of Array.isArray(order.promoDetails) ? order.promoDetails : []) {
          await tx.promotion.updateMany({ where: { id: promo.id }, data: { usageCount: { increment: 1 } } });
        }
      }
      if (method === 'credit' || !order.customerId) return { earned: 0, balance: null };
      const result = await postLoyalty(tx, { order, customerId: order.customerId, pointsRedeemed: spend.points, finalTotal: total, decimals });
      if (result.earned > 0) await tx.order.update({ where: { id }, data: { pointsEarned: result.earned } });
      return result;
    });
    res.json({ ...orderJson(await prisma.order.findUnique({ where: { id }, include: { lines: true } })), pointsBalance: loyalty.balance });
  }));

  roleRoutes(app, prisma, route);
  mastersRoutes(app, prisma, route);
  phase2Routes(app, prisma, route);
  inventoryRoutes(app, prisma, route);
  purchaseRoutes(app, prisma, route);
  kitchenRoutes(app, prisma, route);
  payrollRoutes(app, prisma, route);
  discountRoutes(app, prisma, route);
  shiftRoutes(app, prisma, route, jwtSecret);
  adminRoutes(app, prisma, route);
  peopleRoutes(app, prisma, route);
  offerRoutes(app, prisma, route);

  app.use((error, req, res, next) => {
    if (error instanceof BadRequest) return res.status(400).json({ error: error.message });
    if (error instanceof Unauthorized) return res.status(401).json({ error: error.message });
    if (error instanceof Forbidden) return res.status(403).json({ error: error.message });
    console.error(error);
    res.status(500).json({ error: 'Server error. Check the backend window.' });
  });
  return app;
}
