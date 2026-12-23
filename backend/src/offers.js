import { applyPromotions, DAY_CODES, PROMO_TYPES } from '../../shared/promotions.js';
import { pointsEarned, redemptionPreview } from '../../shared/loyalty.js';
import { needs } from './permissions.js';
import { BadRequest } from './errors.js';

const text = (value, max) => String(value ?? '').trim().slice(0, max);
const opt = (v) => (v === '' || v === null || v === undefined ? null : Number(v));
const pad = (n, len = 4) => String(n).padStart(len, '0');
const dateKey = (d) => new Date(d).toISOString().slice(0, 10);
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const PCT = (v, what) => {
  const n = Number(v);
  if (!(n > 0 && n <= 100)) throw new BadRequest(`${what}: enter a percentage between 0 and 100.`);
  return n;
};
const AMOUNT = (v, what) => {
  const n = Number(v);
  if (!(n > 0)) throw new BadRequest(`${what}: enter an amount greater than 0.`);
  return Math.round(n * 1000) / 1000;
};

export const promoJson = (p) => ({
  id: p.id, code: p.code, title: p.title, description: p.description || '', type: p.type,
  discountPercent: p.discountPercent === null ? null : Number(p.discountPercent),
  discountAmount: p.discountAmount === null ? null : Number(p.discountAmount),
  categoryId: p.categoryId, products: p.products || [], buyGetRows: p.buyGetRows || [],
  minBillAmount: p.minBillAmount === null ? null : Number(p.minBillAmount), couponCode: p.couponCode || '',
  applicableDays: p.applicableDays || '', startTime: p.startTime || '', endTime: p.endTime || '',
  startDate: dateKey(p.startDate), endDate: dateKey(p.endDate), isActive: p.isActive, usageCount: p.usageCount,
});

export const programJson = (p) => ({
  id: p.id, code: p.code, name: p.name, description: p.description || '', status: p.status, earnPointsOn: p.earnPointsOn,
  pointsType: p.pointsType, pointsValue: Number(p.pointsValue), billAmount: Number(p.billAmount),
  allowPointsRedemption: p.allowPointsRedemption, redemptionPoints: p.redemptionPoints, redemptionAmount: Number(p.redemptionAmount),
  minimumPointsRequired: p.minimumPointsRequired, maximumDiscountPerBill: Number(p.maximumDiscountPerBill),
  welcomePointsEnabled: p.welcomePointsEnabled, welcomePointsValue: p.welcomePointsValue,
  pointsIssued: p.pointsIssued, pointsRedeemed: p.pointsRedeemed,
});

// Checks one offer form and returns the columns to save. Throws a message the screen can show.
async function promoData(prisma, b) {
  const type = String(b?.type || '');
  if (!PROMO_TYPES[type]) throw new BadRequest('Choose an offer type.');
  const title = text(b.title, 80);
  if (!title) throw new BadRequest('Enter an offer title.');
  const startDate = String(b.startDate || '');
  const endDate = String(b.endDate || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) throw new BadRequest('Choose the start and end dates.');
  if (endDate < startDate) throw new BadRequest('The end date cannot be before the start date.');
  const data = {
    title, description: text(b.description, 300) || null, type, isActive: b.isActive !== false,
    startDate: new Date(`${startDate}T00:00:00.000Z`), endDate: new Date(`${endDate}T00:00:00.000Z`),
    discountPercent: null, discountAmount: null, categoryId: null, products: [], buyGetRows: [],
    minBillAmount: null, couponCode: null, applicableDays: null, startTime: null, endTime: null,
  };
  const productIds = async (ids) => {
    const found = await prisma.product.findMany({ where: { id: { in: ids } }, select: { id: true } });
    if (found.length !== new Set(ids).size) throw new BadRequest('A chosen product no longer exists.');
  };

  if (type === 'PERCENT_DISCOUNT' || type === 'FLAT_DISCOUNT') {
    const rows = Array.isArray(b.products) ? b.products : [];
    if (!rows.length) throw new BadRequest('Add at least one product.');
    const clean = rows.map((r) => {
      const productId = Number(r.productId);
      if (!Number.isInteger(productId)) throw new BadRequest('Choose a product on every row.');
      return type === 'PERCENT_DISCOUNT'
        ? { productId, discountPercent: PCT(r.discountPercent, 'Discount %') }
        : { productId, discountAmount: AMOUNT(r.discountAmount, 'Discount amount') };
    });
    if (new Set(clean.map((r) => r.productId)).size !== clean.length) throw new BadRequest('A product is listed twice.');
    await productIds(clean.map((r) => r.productId));
    data.products = clean;
  } else if (type === 'BUY_X_GET_Y') {
    const rows = Array.isArray(b.buyGetRows) ? b.buyGetRows : [];
    if (!rows.length) throw new BadRequest('Add at least one buy / get row.');
    const clean = rows.map((r) => {
      const row = { buyProductId: Number(r.buyProductId), buyQty: Number(r.buyQty), getProductId: Number(r.getProductId), getQty: Number(r.getQty) };
      if (!Number.isInteger(row.buyProductId) || !Number.isInteger(row.getProductId)) throw new BadRequest('Choose both products on every row.');
      if (!(Number.isInteger(row.buyQty) && row.buyQty > 0 && Number.isInteger(row.getQty) && row.getQty > 0)) throw new BadRequest('Quantities must be whole numbers above 0.');
      return row;
    });
    await productIds([...clean.map((r) => r.buyProductId), ...clean.map((r) => r.getProductId)]);
    data.buyGetRows = clean;
  } else if (type === 'CATEGORY_DISCOUNT') {
    const categoryId = Number(b.categoryId);
    if (!Number.isInteger(categoryId) || !(await prisma.category.findUnique({ where: { id: categoryId } }))) throw new BadRequest('Choose a category.');
    data.categoryId = categoryId;
    data.discountPercent = PCT(b.discountPercent, 'Discount %');
  } else {
    // Bill offers: a % of the bill or a fixed amount (one of the two).
    const percent = opt(b.discountPercent);
    const amount = opt(b.discountAmount);
    if (type === 'WEEKEND_OFFER' || type === 'HAPPY_HOURS') {
      data.discountPercent = PCT(b.discountPercent, 'Discount %');
    } else if (percent > 0) data.discountPercent = PCT(percent, 'Discount %');
    else data.discountAmount = AMOUNT(amount, 'Discount amount');
    if (type === 'MIN_BILL_DISCOUNT') {
      data.minBillAmount = Number(b.minBillAmount);
      if (!(data.minBillAmount > 0)) throw new BadRequest('Enter the minimum bill amount.');
    }
    if (type === 'COUPON_DISCOUNT') {
      data.couponCode = text(b.couponCode, 30).toUpperCase().replace(/\s+/g, '');
      if (!data.couponCode) throw new BadRequest('Enter a coupon code.');
    }
    if (type === 'WEEKEND_OFFER') {
      const days = [...new Set(String(b.applicableDays || '').split(',').map((d) => d.trim().toUpperCase()).filter(Boolean))];
      if (!days.length || days.some((d) => !DAY_CODES.includes(d))) throw new BadRequest('Choose the days of the week.');
      data.applicableDays = DAY_CODES.filter((d) => days.includes(d)).join(',');
    }
    if (type === 'HAPPY_HOURS') {
      if (!HHMM.test(b.startTime || '') || !HHMM.test(b.endTime || '')) throw new BadRequest('Enter the start and end time.');
      if (b.endTime <= b.startTime) throw new BadRequest('The end time must be after the start time.');
      data.startTime = b.startTime;
      data.endTime = b.endTime;
    }
  }
  return data;
}

function programData(b) {
  const name = text(b?.name, 80);
  if (!name) throw new BadRequest('Enter a program name.');
  const earnPointsOn = ['total-bill', 'visit'].includes(b.earnPointsOn) ? b.earnPointsOn : null;
  if (!earnPointsOn) throw new BadRequest('Choose how points are earned.');
  const pointsType = b.pointsType === 'percentage' ? 'percentage' : 'fixed';
  const pointsValue = Number(b.pointsValue);
  if (!(pointsValue > 0)) throw new BadRequest('Enter the points to give (more than 0).');
  if (earnPointsOn === 'total-bill' && pointsType === 'percentage' && pointsValue > 100) throw new BadRequest('A percentage cannot be above 100.');
  const billAmount = Number(b.billAmount ?? 1);
  if (earnPointsOn === 'total-bill' && pointsType === 'fixed' && !(billAmount > 0)) throw new BadRequest('Enter the bill amount that earns those points.');
  const redemptionPoints = Number(b.redemptionPoints);
  const redemptionAmount = Number(b.redemptionAmount);
  const allow = b.allowPointsRedemption !== false;
  if (allow && !(Number.isInteger(redemptionPoints) && redemptionPoints > 0 && redemptionAmount > 0)) {
    throw new BadRequest('Enter how many points are worth how much money (for example 100 points = 1.000 OMR).');
  }
  const whole = (v, what) => {
    const n = Number(v || 0);
    if (!Number.isInteger(n) || n < 0) throw new BadRequest(`${what} must be a whole number, 0 or more.`);
    return n;
  };
  const welcomePointsEnabled = b.welcomePointsEnabled === true;
  const welcomePointsValue = whole(b.welcomePointsValue, 'Welcome points');
  if (welcomePointsEnabled && welcomePointsValue <= 0) throw new BadRequest('Enter the welcome points (more than 0).');
  const max = Number(b.maximumDiscountPerBill || 0);
  if (!(max >= 0)) throw new BadRequest('The maximum discount cannot be negative.');
  return {
    name, description: text(b.description, 300) || null, status: b.status === 'Inactive' ? 'Inactive' : 'Active',
    earnPointsOn, pointsType, pointsValue, billAmount: billAmount > 0 ? billAmount : 1, allowPointsRedemption: allow,
    redemptionPoints: allow ? redemptionPoints : 100, redemptionAmount: allow ? redemptionAmount : 1,
    minimumPointsRequired: whole(b.minimumPointsRequired, 'Minimum points'), maximumDiscountPerBill: max,
    welcomePointsEnabled, welcomePointsValue: welcomePointsEnabled ? welcomePointsValue : 0,
  };
}

/** Offers that could apply today, as plain numbers for the shared rules. */
export const loadPromotions = async (db) => (await db.promotion.findMany({ where: { isActive: true } })).map(promoJson);

/**
 * Prices the offers for a cart. rows: [{ productId, qty, basePrice, unitPrice }] (numbers).
 * Returns what to save on the order: line discounts are only for the screen, the order keeps the total and the names.
 */
export async function quoteOffers(db, { rows, couponCode, decimals }) {
  const products = await db.product.findMany({ where: { id: { in: rows.map((r) => r.productId) } }, select: { id: true, categoryId: true } });
  const category = new Map(products.map((p) => [p.id, p.categoryId]));
  const lines = rows.map((r, i) => ({ key: String(i), productId: r.productId, categoryId: category.get(r.productId), qty: r.qty, basePrice: r.basePrice, unitPrice: r.unitPrice }));
  const result = applyPromotions({ promos: await loadPromotions(db), lines, couponCode, decimals });
  // Free items: only products that are still on the menu.
  const free = await db.product.findMany({ where: { id: { in: result.freeItems.map((f) => f.productId) }, isActive: true } });
  const freeItems = result.freeItems
    .map((f) => ({ ...f, product: free.find((p) => p.id === f.productId && !p.isSoldOut) }))
    .filter((f) => f.product);
  const applied = result.applied.filter((a) => a.type !== 'BUY_X_GET_Y' || freeItems.some((f) => f.promoId === a.id && f.productId === a.freeProductId));
  return { ...result, freeItems, applied };
}

export function offerRoutes(app, prisma, route) {
  const clash = (what) => (error) => {
    if (error.code === 'P2025') throw new BadRequest(`${what} not found.`);
    throw error;
  };

  // ---- Promotions master (admin, manager) ----
  app.get('/api/promotions', needs('promotions.view'), route(async (req, res) => {
    res.json((await prisma.promotion.findMany({ orderBy: { id: 'desc' } })).map(promoJson));
  }));

  app.get('/api/promotions/options', needs('promotions.view'), route(async (req, res) => {
    const [products, categories] = await Promise.all([
      prisma.product.findMany({ where: { isActive: true }, orderBy: [{ categoryId: 'asc' }, { name: 'asc' }], select: { id: true, name: true, sku: true, price: true, categoryId: true } }),
      prisma.category.findMany({ orderBy: { sortOrder: 'asc' }, select: { id: true, name: true } }),
    ]);
    res.json({ products: products.map((p) => ({ ...p, price: Number(p.price) })), categories, types: PROMO_TYPES });
  }));

  const savePromo = (update) => route(async (req, res) => {
    const data = await promoData(prisma, req.body);
    if (update) {
      const row = await prisma.promotion.update({ where: { id: Number(req.params.id) || 0 }, data }).catch(clash('Offer'));
      return res.json(promoJson(row));
    }
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const last = await prisma.promotion.findFirst({ orderBy: { id: 'desc' }, select: { id: true } });
      try {
        const row = await prisma.promotion.create({ data: { ...data, code: `PROMO-${pad((last?.id || 0) + 1 + attempt)}` } });
        return res.status(201).json(promoJson(row));
      } catch (error) {
        if (error.code !== 'P2002') throw error;
      }
    }
    throw new BadRequest('Could not create a code for this offer. Try again.');
  });
  app.post('/api/promotions', needs('promotions.edit'), savePromo(false));
  app.put('/api/promotions/:id', needs('promotions.edit'), savePromo(true));

  // An offer that was never used is deleted; a used one is only switched off so old bills still show its name.
  app.delete('/api/promotions/:id', needs('promotions.delete'), route(async (req, res) => {
    const id = Number(req.params.id) || 0;
    const row = await prisma.promotion.findUnique({ where: { id } });
    if (!row) throw new BadRequest('Offer not found.');
    if (row.usageCount > 0) {
      await prisma.promotion.update({ where: { id }, data: { isActive: false } });
      return res.json({ deleted: false, message: 'This offer was used on bills, so it was switched off instead of deleted.' });
    }
    await prisma.promotion.delete({ where: { id } });
    res.json({ deleted: true });
  }));

  // Live preview for the POS cart. Money here is only shown; the order is priced again when it is saved.
  app.post('/api/offers/preview', needs('orders.create'), route(async (req, res) => {
    const { lines, couponCode } = req.body || {};
    if (!Array.isArray(lines) || lines.length === 0 || lines.length > 100) return res.json({ promoDiscount: 0, applied: [], freeItems: [], lineDiscounts: {} });
    const ids = lines.map((l) => Number(l.productId) || 0);
    const products = await prisma.product.findMany({ where: { id: { in: ids }, isActive: true } });
    const rows = lines.filter((l) => products.some((p) => p.id === Number(l.productId))).map((l) => {
      const p = products.find((x) => x.id === Number(l.productId));
      return { productId: p.id, qty: Math.max(1, Math.floor(Number(l.qty) || 1)), basePrice: Number(p.price), unitPrice: Math.max(Number(l.unitPrice) || 0, 0) };
    });
    const { decimals } = (await prisma.setting.findUnique({ where: { id: 1 } })) || { decimals: 3 };
    const quote = await quoteOffers(prisma, { rows, couponCode, decimals });
    res.json({
      promoDiscount: quote.promoDiscount, applied: quote.applied,
      freeItems: quote.freeItems.map((f) => ({ productId: f.productId, name: f.product.name, qty: f.qty, title: f.title })),
    });
  }));

  // ---- Loyalty programs (admin, manager) ----
  app.get('/api/loyalty/programs', needs('loyalty.view'), route(async (req, res) => {
    res.json((await prisma.loyaltyProgram.findMany({ orderBy: { id: 'desc' } })).map(programJson));
  }));

  const saveProgram = (update) => route(async (req, res) => {
    const data = programData(req.body);
    if (update) {
      const row = await prisma.loyaltyProgram.update({ where: { id: Number(req.params.id) || 0 }, data }).catch(clash('Loyalty program'));
      return res.json(programJson(row));
    }
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const last = await prisma.loyaltyProgram.findFirst({ orderBy: { id: 'desc' }, select: { id: true } });
      try {
        const row = await prisma.loyaltyProgram.create({ data: { ...data, code: `LP-${pad((last?.id || 0) + 1 + attempt)}` } });
        return res.status(201).json(programJson(row));
      } catch (error) {
        if (error.code !== 'P2002') throw error;
      }
    }
    throw new BadRequest('Could not create a code for this program. Try again.');
  });
  app.post('/api/loyalty/programs', needs('loyalty.edit'), saveProgram(false));
  app.put('/api/loyalty/programs/:id', needs('loyalty.edit'), saveProgram(true));

  app.delete('/api/loyalty/programs/:id', needs('loyalty.delete'), route(async (req, res) => {
    const id = Number(req.params.id) || 0;
    const row = await prisma.loyaltyProgram.findUnique({ where: { id } });
    if (!row) throw new BadRequest('Loyalty program not found.');
    if (row.pointsIssued > 0 || row.pointsRedeemed > 0) {
      await prisma.loyaltyProgram.update({ where: { id }, data: { status: 'Inactive' } });
      return res.json({ deleted: false, message: 'Points were already given by this program, so it was switched off instead of deleted.' });
    }
    await prisma.loyaltyProgram.delete({ where: { id } });
    res.json({ deleted: true });
  }));

  // Customers and their points (the totals come from the ledger).
  app.get('/api/loyalty/customers', needs('loyalty.view'), route(async (req, res) => {
    const [customers, sums] = await Promise.all([
      prisma.customer.findMany({ orderBy: { name: 'asc' } }),
      prisma.loyaltyTransaction.groupBy({ by: ['customerId', 'type'], _sum: { points: true } }),
    ]);
    const total = (id, ...types) => sums.filter((s) => s.customerId === id && types.includes(s.type)).reduce((t, s) => t + (s._sum.points || 0), 0);
    res.json(customers.map((c) => ({
      id: c.id, name: c.name, mobile: c.mobile, points: c.loyaltyPoints,
      earned: total(c.id, 'EARN', 'WELCOME'), redeemed: -total(c.id, 'REDEEM'),
    })));
  }));

  app.get('/api/loyalty/customers/:id/history', needs('loyalty.view'), route(async (req, res) => {
    const rows = await prisma.loyaltyTransaction.findMany({ where: { customerId: Number(req.params.id) || 0 }, orderBy: { id: 'desc' }, take: 100, include: { order: { select: { id: true } } } });
    res.json(rows.map((r) => ({ id: r.id, type: r.type, points: r.points, balanceAfter: r.balanceAfter, note: r.note || '', createdAt: r.createdAt, billNumber: r.order ? 1000 + r.order.id : null })));
  }));

  // A manual correction (for example a gift or a mistake). Admin only.
  app.post('/api/loyalty/customers/:id/adjust', needs('loyalty.adjust'), route(async (req, res) => {
    const id = Number(req.params.id) || 0;
    const points = Number(req.body?.points);
    const note = text(req.body?.note, 200);
    if (!Number.isInteger(points) || points === 0 || Math.abs(points) > 100000) throw new BadRequest('Enter the points to add or take off (a whole number, not 0).');
    if (!note) throw new BadRequest('Enter a reason.');
    const balance = await prisma.$transaction(async (tx) => {
      const customer = await tx.customer.findUnique({ where: { id } });
      if (!customer) throw new BadRequest('Customer not found.');
      if (points < 0 && customer.loyaltyPoints + points < 0) throw new BadRequest(`The customer has only ${customer.loyaltyPoints} points.`);
      const updated = await tx.customer.update({ where: { id }, data: { loyaltyPoints: { increment: points } } });
      await tx.loyaltyTransaction.create({ data: { customerId: id, type: 'ADJUST', points, balanceAfter: updated.loyaltyPoints, note } });
      return updated.loyaltyPoints;
    });
    res.json({ points: balance });
  }));

  // For the POS: the customer's balance and the rule that prices a point.
  app.get('/api/loyalty/customer/:id', needs('orders.create'), route(async (req, res) => {
    const customer = await prisma.customer.findUnique({ where: { id: Number(req.params.id) || 0 } });
    if (!customer) throw new BadRequest('Customer not found.');
    const programs = await prisma.loyaltyProgram.findMany({ where: { status: 'Active' }, orderBy: { id: 'asc' } });
    const redeem = programs.find((p) => p.allowPointsRedemption);
    res.json({ points: customer.loyaltyPoints, program: redeem ? programJson(redeem) : null, earns: programs.length > 0 });
  }));
}

/**
 * Called inside the payment transaction, once the bill is saved as paid (not for credit).
 * Moves the redeemed points, credits the earned points and welcome points, and returns what to show.
 */
export async function postLoyalty(tx, { order, customerId, pointsDiscount, pointsRedeemed, finalTotal, decimals }) {
  if (!customerId) return { earned: 0, balance: null };
  const programs = await tx.loyaltyProgram.findMany({ where: { status: 'Active' }, orderBy: { id: 'asc' } });
  const post = async (type, points, programId, note) => {
    if (points === 0) return null;
    const c = await tx.customer.update({ where: { id: customerId }, data: { loyaltyPoints: { increment: points } } });
    await tx.loyaltyTransaction.create({ data: { customerId, orderId: order.id, programId: programId || null, type, points, balanceAfter: c.loyaltyPoints, note: note || null } });
    if (programId) {
      await tx.loyaltyProgram.update({ where: { id: programId }, data: points > 0 ? { pointsIssued: { increment: points } } : { pointsRedeemed: { increment: -points } } });
    }
    return c.loyaltyPoints;
  };

  if (pointsRedeemed > 0) {
    // Stops two tills spending the same points: the balance must still cover them.
    const taken = await tx.customer.updateMany({ where: { id: customerId, loyaltyPoints: { gte: pointsRedeemed } }, data: { loyaltyPoints: { decrement: pointsRedeemed } } });
    if (taken.count === 0) throw new BadRequest('The customer no longer has enough points.');
    const c = await tx.customer.findUnique({ where: { id: customerId } });
    const program = programs.find((p) => p.allowPointsRedemption);
    await tx.loyaltyTransaction.create({ data: { customerId, orderId: order.id, programId: program?.id ?? null, type: 'REDEEM', points: -pointsRedeemed, balanceAfter: c.loyaltyPoints, note: `Bill #${1000 + order.id}` } });
    if (program) await tx.loyaltyProgram.update({ where: { id: program.id }, data: { pointsRedeemed: { increment: pointsRedeemed } } });
  }

  // Welcome points: once per customer, with the first program that has them switched on.
  const welcome = programs.find((p) => p.welcomePointsEnabled && p.welcomePointsValue > 0);
  if (welcome && !(await tx.loyaltyTransaction.findFirst({ where: { customerId, type: 'WELCOME' } }))) {
    await post('WELCOME', welcome.welcomePointsValue, welcome.id, 'Welcome points');
  }
  let earned = 0;
  for (const program of programs.map((p) => ({ ...p, pointsValue: Number(p.pointsValue), billAmount: Number(p.billAmount) }))) {
    const points = pointsEarned(program, finalTotal);
    if (points > 0) {
      earned += points;
      await post('EARN', points, program.id, `Bill #${1000 + order.id}`);
    }
  }
  const customer = await tx.customer.findUnique({ where: { id: customerId } });
  return { earned, balance: customer.loyaltyPoints };
}

export { redemptionPreview };
