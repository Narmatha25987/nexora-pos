import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { BadRequest, Forbidden } from './errors.js';
import { audit, loadPermissions, needs, needsAny } from './permissions.js';
import { cashDifference, expectedCash, parseMoney, totalsByMethod } from '../../shared/cash.js';

const num = (v) => Number(v ?? 0);
const r3 = (n) => Math.round(n * 1000) / 1000;
const TZ = process.env.SHOP_TIMEZONE || 'Asia/Muscat';
// The shop's calendar day (YYYY-MM-DD), not the server's.
export const businessDayOf = (date = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);

const MAX_PIN_FAILURES = 5;
const PIN_LOCK_MS = 60_000;

// A manager's approval for a discount, void or refund. A person who may pay cash out is a manager and needs none.
const APPROVAL_ACTIONS = ['discount', 'void', 'refund'];
export const approvalChecker = (jwtSecret) => (req, action, token) => {
  if (req.permissions.has('drawer.payout')) return { id: null, name: null };
  try {
    const p = jwt.verify(String(token || ''), jwtSecret);
    if (p.t === 'approval' && p.action === action && p.uid === req.user.id) return { id: p.aid, name: p.an };
  } catch { /* falls through */ }
  throw new Forbidden('Manager approval needed.');
};

export function shiftRoutes(app, prisma, route, jwtSecret) {
  const pinFailures = new Map(); // user id -> { count, until }

  const movementJson = (m) => ({
    id: m.id, type: m.type, amount: num(m.amount), reason: m.reason || '', expectedCash: m.expectedCash == null ? null : num(m.expectedCash),
    difference: m.difference == null ? null : num(m.difference), userName: m.userName, approvedByName: m.approvedByName || null, createdAt: m.createdAt,
  });

  // The numbers of one shift, worked out from its orders and drawer movements.
  async function summary(shift) {
    const [orders, moves] = await Promise.all([
      prisma.order.findMany({ where: { shiftId: shift.id, paymentMethod: { not: null } } }),
      prisma.cashMovement.findMany({ where: { shiftId: shift.id }, orderBy: { id: 'asc' } }),
    ]);
    // A refunded bill stays in the shift where the money was taken; the refund shows as a Pay Out in the shift that paid it back.
    const billed = orders.filter((o) => o.status !== 'CANCELLED' || o.refundedAt).map((o) => (o.refundedAt ? { ...o, status: 'COMPLETED' } : o));
    const totals = totalsByMethod(billed);
    const payIn = r3(moves.filter((m) => m.type === 'IN').reduce((t, m) => t + num(m.amount), 0));
    const payOut = r3(moves.filter((m) => m.type === 'OUT').reduce((t, m) => t + num(m.amount), 0));
    const expected = expectedCash({ opening: num(shift.openingCash), cashSales: totals.cashSales, payIn, payOut });
    return {
      id: shift.id, userName: shift.userName, businessDay: shift.businessDay, status: shift.status, openedAt: shift.openedAt, closedAt: shift.closedAt || null,
      openingCash: num(shift.openingCash), cashSales: totals.cashSales, payIn, payOut, expectedCash: shift.status === 'CLOSED' ? num(shift.expectedCash) : expected,
      countedCash: shift.countedCash == null ? null : num(shift.countedCash), difference: shift.difference == null ? null : num(shift.difference),
      closeNote: shift.closeNote || '', bills: billed.length, sales: totals.sales, discounts: totals.discounts,
      byMethod: Object.entries(totals.byMethod).map(([key, v]) => ({ key, bills: v.bills, amount: v.amount })),
      movements: moves.map(movementJson),
    };
  }

  const openShiftOf = (userId) => prisma.shift.findFirst({ where: { userId, status: 'OPEN' } });
  const mine = async (req) => {
    const shift = await openShiftOf(req.user.id);
    if (!shift) throw new BadRequest('Open your shift first.');
    return shift;
  };

  // Another person with the pay-out permission types their PIN so a cashier can pay cash out.
  async function managerFor(req, pin) { // the manager needs the pay-out permission (see drawer.payout)
    const entry = pinFailures.get(req.user.id);
    if (entry && entry.until > Date.now()) throw new BadRequest(`Too many wrong PINs. Try again in ${Math.ceil((entry.until - Date.now()) / 1000)} seconds.`);
    const code = String(pin || '').trim();
    if (!/^\d{4,6}$/.test(code)) throw new BadRequest('A manager must enter their PIN (4 to 6 digits).');
    const holders = (await prisma.user.findMany({ where: { isActive: true, pinHash: { not: null } } })).filter((u) => u.id !== req.user.id);
    for (const u of holders) {
      if (!(await loadPermissions(prisma, u.role)).includes('drawer.payout')) continue;
      if (await bcrypt.compare(code, u.pinHash)) { pinFailures.delete(req.user.id); return u; }
    }
    const count = (entry?.count || 0) + 1;
    pinFailures.set(req.user.id, { count: count >= MAX_PIN_FAILURES ? 0 : count, until: count >= MAX_PIN_FAILURES ? Date.now() + PIN_LOCK_MS : 0 });
    throw new Forbidden('That manager PIN is not correct.');
  }

  // ---- the cashier's own shift ----
  app.get('/api/shifts/current', needs('shift.operate'), route(async (req, res) => {
    const shift = await openShiftOf(req.user.id);
    res.json({ shift: shift ? await summary(shift) : null, businessDay: businessDayOf(), hasPin: Boolean((await prisma.user.findUnique({ where: { id: req.user.id } }))?.pinHash) });
  }));

  app.post('/api/shifts/open', needs('shift.operate'), route(async (req, res) => {
    if (await openShiftOf(req.user.id)) throw new BadRequest('Your shift is already open.');
    const openingCash = parseMoney(req.body?.openingCash);
    if (openingCash === null) throw new BadRequest('Enter the opening cash in the drawer. Type 0 if it is empty.');
    const outlet = req.user.outletId ? { id: req.user.outletId } : await prisma.outlet.findFirst({ where: { isMain: true } });
    const shift = await prisma.shift.create({ data: { userId: req.user.id, userName: req.user.name, outletId: outlet?.id ?? null, businessDay: businessDayOf(), openingCash } });
    await audit(prisma, req, { action: 'SHIFT_OPENED', entity: 'Shift', entityId: shift.id, details: { openingCash } });
    res.status(201).json(await summary(shift));
  }));

  app.post('/api/shifts/current/movement', needs('shift.operate'), route(async (req, res) => {
    const shift = await mine(req);
    const type = req.body?.type;
    if (!['IN', 'OUT'].includes(type)) throw new BadRequest('Choose Pay In or Pay Out.');
    const amount = parseMoney(req.body?.amount, { allowZero: false });
    if (amount === null) throw new BadRequest('Enter an amount more than 0 with up to 3 decimals.');
    const reason = String(req.body?.reason || '').trim().slice(0, 200);
    if (!reason) throw new BadRequest('Write the reason.');
    let approver = null;
    if (type === 'OUT') {
      const now = await summary(shift);
      if (amount > now.expectedCash) throw new BadRequest(`There is only ${now.expectedCash.toFixed(3)} in the drawer.`);
      if (!req.permissions.has('drawer.payout')) approver = await managerFor(req, req.body?.managerPin);
    }
    const row = await prisma.cashMovement.create({ data: {
      shiftId: shift.id, type, amount, reason, userId: req.user.id, userName: req.user.name,
      approvedById: approver?.id ?? null, approvedByName: approver?.name ?? null,
    } });
    await audit(prisma, req, { action: type === 'IN' ? 'CASH_PAY_IN' : 'CASH_PAY_OUT', entity: 'Shift', entityId: shift.id, details: { amount, reason, approvedBy: approver?.name || null } });
    res.status(201).json(movementJson(row));
  }));

  app.post('/api/shifts/current/check', needs('shift.operate'), route(async (req, res) => {
    const shift = await mine(req);
    const counted = parseMoney(req.body?.counted);
    if (counted === null) throw new BadRequest('Enter the cash you counted.');
    const { expectedCash: expected } = await summary(shift);
    const difference = cashDifference(counted, expected);
    const row = await prisma.cashMovement.create({ data: { shiftId: shift.id, type: 'CHECK', amount: counted, expectedCash: expected, difference, userId: req.user.id, userName: req.user.name } });
    res.status(201).json(movementJson(row));
  }));

  app.post('/api/shifts/current/close', needs('shift.operate'), route(async (req, res) => {
    const shift = await mine(req);
    const counted = parseMoney(req.body?.counted);
    if (counted === null) throw new BadRequest('Enter the cash you counted.');
    const { expectedCash: expected } = await summary(shift);
    const difference = cashDifference(counted, expected);
    const note = String(req.body?.note || '').trim().slice(0, 300);
    if (difference !== 0 && !note) throw new BadRequest('The drawer is not balanced. Write a short note to explain the difference.');
    const done = await prisma.shift.updateMany({ where: { id: shift.id, status: 'OPEN' }, data: { status: 'CLOSED', closedAt: new Date(), expectedCash: expected, countedCash: counted, difference, closeNote: note || null } });
    if (done.count === 0) throw new BadRequest('This shift was already closed.');
    await audit(prisma, req, { action: 'SHIFT_CLOSED', entity: 'Shift', entityId: shift.id, details: { expected, counted, difference } });
    res.json(await summary(await prisma.shift.findUnique({ where: { id: shift.id } })));
  }));

  // A cashier asks a manager to approve a discount, void or refund: the manager types their PIN, the screen gets a 30-minute token.
  app.post('/api/approvals', route(async (req, res) => {
    const action = req.body?.action;
    if (!APPROVAL_ACTIONS.includes(action)) throw new BadRequest('Unknown approval.');
    if (req.permissions.has('drawer.payout')) return res.json({ token: null, approvedBy: null });
    const manager = await managerFor(req, req.body?.pin, 'approve this');
    await audit(prisma, req, { action: 'APPROVAL_GIVEN', entity: 'User', entityId: manager.id, details: { action, approvedBy: manager.name } });
    res.json({ token: jwt.sign({ t: 'approval', action, uid: req.user.id, aid: manager.id, an: manager.name }, jwtSecret, { expiresIn: '30m' }), approvedBy: manager.name });
  }));

  // Refund a billed order: the bill is cancelled with a reason; cash paid back comes out of the drawer of whoever pays it.
  app.post('/api/orders/:id/refund', needs('orders.void'), route(async (req, res) => {
    const id = Number(req.params.id) || 0;
    const reason = String(req.body?.reason || '').trim().slice(0, 200);
    if (!reason) throw new BadRequest('Write the reason for the refund.');
    const order = await prisma.order.findUnique({ where: { id } });
    if (!order || !order.paymentMethod) throw new BadRequest('Only a billed order can be refunded.');
    if (order.status === 'CANCELLED') throw new BadRequest('This order is already cancelled or refunded.');
    const approver = approvalChecker(jwtSecret)(req, 'refund', req.body?.approvalToken);
    const total = num(order.total);
    const cash = order.paymentMethod === 'cash' ? total : order.paymentMethod === 'split' ? r3((order.paymentSplits || []).filter((p) => p.method === 'cash').reduce((t, p) => t + num(p.amount), 0)) : 0;
    const mineShift = req.permissions.has('shift.operate') ? await openShiftOf(req.user.id) : null;
    if (cash > 0 && req.permissions.has('shift.operate')) {
      if (!mineShift) throw new BadRequest('Open your shift first, so the cash paid back is recorded.');
      const now = await summary(mineShift);
      if (cash > now.expectedCash) throw new BadRequest(`There is only ${now.expectedCash.toFixed(3)} in the drawer to pay back ${cash.toFixed(3)}.`);
    }
    const updated = await prisma.$transaction(async (tx) => {
      const done = await tx.order.updateMany({ where: { id, paymentMethod: order.paymentMethod }, data: { status: 'CANCELLED', refundedAt: new Date(), refundReason: reason, refundedByName: req.user.name, refundAmount: total, cancelApprovedByName: approver.name } });
      if (done.count === 0) throw new BadRequest('This order was just changed on another screen.');
      if (cash > 0 && mineShift) {
        await tx.cashMovement.create({ data: { shiftId: mineShift.id, type: 'OUT', amount: cash, reason: `Refund bill #${1000 + id}: ${reason}`.slice(0, 200), userId: req.user.id, userName: req.user.name, approvedById: approver.id, approvedByName: approver.name } });
      }
      // Points earned on the bill come back off, points spent on it are given back.
      const back = (order.pointsRedeemed || 0) - (order.pointsEarned || 0);
      if (order.customerId && back !== 0) {
        const c = await tx.customer.update({ where: { id: order.customerId }, data: { loyaltyPoints: { increment: back } } });
        await tx.loyaltyTransaction.create({ data: { customerId: order.customerId, orderId: id, programId: null, type: 'REFUND', points: back, balanceAfter: c.loyaltyPoints, note: `Refund bill #${1000 + id}` } });
      }
      return tx.order.findUnique({ where: { id }, include: { lines: true } });
    });
    await audit(prisma, req, { action: 'ORDER_REFUNDED', entity: 'Order', entityId: id, details: { total, cash, reason, approvedBy: approver.name } });
    res.json({ id, status: updated.status, refundAmount: total, cashBack: cash });
  }));

  // A manager sets or changes their own PIN (needs the account password).
  app.post('/api/me/pin', needs('drawer.payout'), route(async (req, res) => {
    const pin = String(req.body?.pin || '').trim();
    if (!/^\d{4,6}$/.test(pin)) throw new BadRequest('The PIN must be 4 to 6 digits.');
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    if (!(await bcrypt.compare(String(req.body?.password || ''), user.passwordHash))) throw new Forbidden('Your password is not correct.');
    await prisma.user.update({ where: { id: user.id }, data: { pinHash: await bcrypt.hash(pin, 10) } });
    await audit(prisma, req, { action: 'MANAGER_PIN_SET', entity: 'User', entityId: user.id, details: {} });
    res.json({ ok: true });
  }));

  // ---- managers: every shift and the end of the day ----
  app.get('/api/shifts', needsAny('day.close', 'shift.operate'), route(async (req, res) => {
    const all = req.permissions.has('day.close');
    const day = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.day || '')) ? String(req.query.day) : businessDayOf();
    const rows = await prisma.shift.findMany({ where: { businessDay: day, ...(all ? {} : { userId: req.user.id }) }, orderBy: { id: 'asc' } });
    const closed = await prisma.dayClose.findUnique({ where: { businessDay: day } });
    res.json({ day, closed: closed ? { closedAt: closed.closedAt, closedByName: closed.closedByName, note: closed.note || '' } : null, shifts: await Promise.all(rows.map(summary)) });
  }));

  async function daySnapshot(day) {
    const shifts = await prisma.shift.findMany({ where: { businessDay: day }, orderBy: { id: 'asc' } });
    const sums = await Promise.all(shifts.map(summary));
    const byMethod = {};
    for (const s of sums) for (const m of s.byMethod) { const r = (byMethod[m.key] ||= { bills: 0, amount: 0 }); r.bills += m.bills; r.amount = r3(r.amount + m.amount); }
    const add = (k) => r3(sums.reduce((t, s) => t + s[k], 0));
    return {
      day, open: shifts.filter((s) => s.status === 'OPEN').length, shiftCount: shifts.length, bills: sums.reduce((t, s) => t + s.bills, 0),
      sales: add('sales'), discounts: add('discounts'), cashSales: add('cashSales'), payIn: add('payIn'), payOut: add('payOut'),
      expectedCash: add('expectedCash'), countedCash: r3(sums.reduce((t, s) => t + (s.countedCash ?? 0), 0)), difference: r3(sums.reduce((t, s) => t + (s.difference ?? 0), 0)),
      byMethod: Object.entries(byMethod).map(([key, v]) => ({ key, ...v })),
    };
  }

  app.get('/api/days/summary', needs('day.close'), route(async (req, res) => {
    const day = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.day || '')) ? String(req.query.day) : businessDayOf();
    res.json(await daySnapshot(day));
  }));

  app.post('/api/days/close', needs('day.close'), route(async (req, res) => {
    const day = /^\d{4}-\d{2}-\d{2}$/.test(String(req.body?.day || '')) ? String(req.body.day) : businessDayOf();
    if (await prisma.dayClose.findUnique({ where: { businessDay: day } })) throw new BadRequest('This day is already closed.');
    const snap = await daySnapshot(day);
    if (snap.open > 0) throw new BadRequest(`${snap.open} shift${snap.open > 1 ? 's are' : ' is'} still open. Close ${snap.open > 1 ? 'them' : 'it'} first.`);
    const row = await prisma.dayClose.create({ data: { businessDay: day, closedById: req.user.id, closedByName: req.user.name, note: String(req.body?.note || '').trim().slice(0, 300) || null, snapshot: JSON.stringify(snap) } });
    await audit(prisma, req, { action: 'DAY_CLOSED', entity: 'DayClose', entityId: row.id, details: { day, sales: snap.sales } });
    res.status(201).json(snap);
  }));

  // ---- sold-out switches for products and ingredients (the till's "Product availability") ----
  const productRow = (p) => ({ id: p.id, name: p.name, available: !p.isSoldOut });
  app.get('/api/availability/products', needs('availability.toggle'), route(async (req, res) => {
    const rows = await prisma.product.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } });
    res.json(rows.map(productRow));
  }));

  app.patch('/api/availability/products/:id', needs('availability.toggle'), route(async (req, res) => {
    const id = Number(req.params.id) || 0;
    if (typeof req.body?.available !== 'boolean') throw new BadRequest('Choose available or sold out.');
    const row = await prisma.product.findUnique({ where: { id } });
    if (!row) throw new BadRequest('Product not found.');
    const updated = await prisma.product.update({ where: { id }, data: { isSoldOut: !req.body.available } });
    await audit(prisma, req, { action: req.body.available ? 'PRODUCT_AVAILABLE' : 'PRODUCT_SOLD_OUT', entity: 'Product', entityId: id, details: { name: row.name } });
    res.json(productRow(updated));
  }));

  app.get('/api/availability', needsAny('availability.toggle', 'ingredients.view'), route(async (req, res) => {
    const rows = await prisma.ingredient.findMany({ where: { recipeItems: { some: {} } }, orderBy: { name: 'asc' } });
    res.json(rows.map((i) => ({ id: i.id, name: i.name, unit: i.unit, available: i.isActive !== false })));
  }));

  app.patch('/api/availability/ingredients/:id', needs('availability.toggle'), route(async (req, res) => {
    const id = Number(req.params.id) || 0;
    if (typeof req.body?.available !== 'boolean') throw new BadRequest('Choose available or sold out.');
    const row = await prisma.ingredient.findUnique({ where: { id } });
    if (!row) throw new BadRequest('Ingredient not found.');
    const updated = await prisma.ingredient.update({ where: { id }, data: { isActive: req.body.available } });
    await audit(prisma, req, { action: req.body.available ? 'INGREDIENT_AVAILABLE' : 'INGREDIENT_SOLD_OUT', entity: 'Ingredient', entityId: id, details: { name: row.name } });
    res.json({ id, name: updated.name, unit: updated.unit, available: updated.isActive !== false });
  }));
}

// Used by the payment route: the shift the money goes into. Cashiers cannot take payment without one.
export async function shiftForPayment(prisma, req) {
  if (!req.permissions.has('shift.operate')) return null;
  const shift = await prisma.shift.findFirst({ where: { userId: req.user.id, status: 'OPEN' } });
  if (!shift) throw new BadRequest('Open your shift first. Tap Home, then Open Shift.');
  return shift;
}
