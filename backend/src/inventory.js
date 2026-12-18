import { BadRequest } from './errors.js';
import { audit, needs, needsAny } from './permissions.js';

const round = (n, d = 3) => Math.round(n * 10 ** d) / 10 ** d;
const text = (value, max) => String(value ?? '').trim().slice(0, max);
const num = (v) => Number(v ?? 0);

export const WASTAGE_REASONS = ['EXPIRED', 'SPOILED', 'DAMAGED', 'SPILLED', 'STAFF_MEAL', 'OTHER'];
export const ADJUST_REASONS = ['FOUND', 'LOST', 'CORRECTION', 'OPENING', 'OTHER'];

// Stock on hand per "outletId:ingredientId", from the ledger.
export async function onHand(db, { outletId, ingredientIds } = {}) {
  const where = {};
  if (outletId) where.outletId = outletId;
  if (ingredientIds) where.ingredientId = { in: ingredientIds };
  const rows = await db.stockMovement.groupBy({ by: ['outletId', 'ingredientId'], where, _sum: { qty: true } });
  return new Map(rows.map((r) => [`${r.outletId}:${r.ingredientId}`, round(num(r._sum.qty))]));
}

export const stockOf = (map, outletId, ingredientId) => map.get(`${outletId}:${ingredientId}`) ?? 0;

const ingredientRow = (i) => ({ ingredientId: i.id, sku: i.sku, name: i.name, unit: i.unit, category: i.category || '', costPerUnit: num(i.costPerUnit), reorderLevel: num(i.reorderLevel) });
const statusOf = (qty, level) => (qty <= 0 ? 'OUT' : level > 0 && qty <= level ? 'LOW' : 'OK');

export function movementJson(m, names) {
  return {
    id: m.id, createdAt: m.createdAt, type: m.type, qty: num(m.qty), reason: m.reason || '', note: m.note || '', username: m.username || '',
    outletId: m.outletId, outlet: names.outlets.get(m.outletId) || '', ingredientId: m.ingredientId, ingredient: names.ingredients.get(m.ingredientId)?.name || '',
    unit: names.ingredients.get(m.ingredientId)?.unit || '', unitCost: m.unitCost == null ? null : num(m.unitCost),
    batchNo: m.batchNo || '', expiryDate: m.expiryDate || null,
  };
}

export function inventoryRoutes(app, prisma, route) {
  const mainOutletId = async () => (await prisma.outlet.findFirst({ where: { isMain: true }, select: { id: true } }))?.id ?? null;
  const outletOr400 = async (value) => {
    const id = Number(value);
    const outlet = Number.isInteger(id) && id > 0 ? await prisma.outlet.findUnique({ where: { id } }) : null;
    if (!outlet) throw new BadRequest('Choose an outlet.');
    if (!outlet.isActive) throw new BadRequest(`${outlet.name} is switched off.`);
    return outlet;
  };
  const ingredientOr400 = async (value) => {
    const id = Number(value);
    const row = Number.isInteger(id) && id > 0 ? await prisma.ingredient.findUnique({ where: { id } }) : null;
    if (!row) throw new BadRequest('Choose an ingredient.');
    return row;
  };
  const names = async () => {
    const [outlets, ingredients] = await Promise.all([prisma.outlet.findMany(), prisma.ingredient.findMany()]);
    return { outlets: new Map(outlets.map((o) => [o.id, o.name])), ingredients: new Map(ingredients.map((i) => [i.id, i])) };
  };
  const who = (req) => ({ userId: req.user?.id ?? null, username: req.user?.username ?? null });
  const qtyOf = (value, what = 'Quantity') => {
    const q = round(Number(value));
    if (!(q > 0)) throw new BadRequest(`${what} must be more than 0.`);
    if (q > 1_000_000) throw new BadRequest(`${what} is too large.`);
    return q;
  };

  // ---- Reading stock ----
  const viewStock = needsAny('stock_overview.view', 'outlet_stock.view', 'stock_valuation.view', 'stock_adjustments.view', 'wastage.view', 'stock_count.view', 'stock_transfers.view');

  // One outlet (default: the person's own, else the main one), or ?outletId=all for every outlet together.
  app.get('/api/stock/overview', viewStock, route(async (req, res) => {
    const all = req.query.outletId === 'all';
    const outletId = all ? null : Number(req.query.outletId) || req.user.outletId || (await mainOutletId());
    const [ingredients, stock, outlets] = await Promise.all([
      prisma.ingredient.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } }),
      onHand(prisma, { outletId }),
      prisma.outlet.findMany({ where: { isActive: true }, orderBy: [{ isMain: 'desc' }, { name: 'asc' }] }),
    ]);
    const qtyFor = (id) => (all ? outlets.reduce((s, o) => s + stockOf(stock, o.id, id), 0) : stockOf(stock, outletId, id));
    const rows = ingredients.map((i) => {
      const onHandQty = round(qtyFor(i.id));
      const base = ingredientRow(i);
      return { ...base, onHand: onHandQty, status: statusOf(onHandQty, base.reorderLevel), value: round(onHandQty * base.costPerUnit) };
    });
    res.json({
      outletId: all ? 'all' : outletId, rows,
      totals: { items: rows.length, low: rows.filter((r) => r.status === 'LOW').length, out: rows.filter((r) => r.status === 'OUT').length, value: round(rows.reduce((s, r) => s + Math.max(0, r.value), 0)) },
    });
  }));

  // Every ingredient against every outlet.
  app.get('/api/stock/by-outlet', viewStock, route(async (req, res) => {
    const [ingredients, stock, outlets] = await Promise.all([
      prisma.ingredient.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } }),
      onHand(prisma),
      prisma.outlet.findMany({ where: { isActive: true }, orderBy: [{ isMain: 'desc' }, { name: 'asc' }] }),
    ]);
    res.json({
      outlets: outlets.map((o) => ({ id: o.id, name: o.name, isMain: o.isMain })),
      rows: ingredients.map((i) => {
        const perOutlet = Object.fromEntries(outlets.map((o) => [o.id, stockOf(stock, o.id, i.id)]));
        return { ...ingredientRow(i), perOutlet, total: round(Object.values(perOutlet).reduce((s, q) => s + q, 0)) };
      }),
    });
  }));

  app.get('/api/stock/valuation', needs('stock_valuation.view'), route(async (req, res) => {
    const all = req.query.outletId === 'all' || !req.query.outletId;
    const outletId = all ? null : Number(req.query.outletId);
    const [ingredients, stock, outlets] = await Promise.all([
      prisma.ingredient.findMany({ orderBy: { name: 'asc' } }), onHand(prisma, { outletId }), prisma.outlet.findMany({ orderBy: { name: 'asc' } }),
    ]);
    const rows = ingredients.map((i) => {
      const qty = round(outlets.reduce((s, o) => s + (all || o.id === outletId ? stockOf(stock, o.id, i.id) : 0), 0));
      const cost = num(i.costPerUnit);
      return { ...ingredientRow(i), onHand: qty, value: round(Math.max(0, qty) * cost) };
    }).filter((r) => r.onHand !== 0);
    const byCategory = {};
    for (const r of rows) byCategory[r.category || ''] = round((byCategory[r.category || ''] || 0) + r.value);
    const byOutlet = outlets.map((o) => ({
      id: o.id, name: o.name,
      value: round(ingredients.reduce((s, i) => s + Math.max(0, stockOf(stock, o.id, i.id)) * num(i.costPerUnit), 0)),
    })).filter((o) => all && o.value > 0);
    res.json({ outletId: all ? 'all' : outletId, rows, total: round(rows.reduce((s, r) => s + r.value, 0)), byCategory, byOutlet });
  }));

  // The ledger, newest first. ?type=ADJUSTMENT or WASTAGE (or any), ?outletId=, ?ingredientId=
  app.get('/api/stock/movements', viewStock, route(async (req, res) => {
    const where = {};
    if (req.query.type) where.type = { in: String(req.query.type).split(',').map((t) => t.trim().toUpperCase()).slice(0, 12) };
    if (Number(req.query.outletId)) where.outletId = Number(req.query.outletId);
    if (Number(req.query.ingredientId)) where.ingredientId = Number(req.query.ingredientId);
    const limit = Math.min(500, Math.max(1, Number(req.query.limit) || 100));
    const [rows, n] = await Promise.all([prisma.stockMovement.findMany({ where, orderBy: { id: 'desc' }, take: limit }), names()]);
    res.json(rows.map((m) => movementJson(m, n)));
  }));

  // Batches that arrived with an expiry date and expire within ?days (default 14), soonest first.
  app.get('/api/stock/expiry', viewStock, route(async (req, res) => {
    const days = Math.min(365, Math.max(1, Number(req.query.days) || 14));
    const until = new Date(Date.now() + days * 86_400_000);
    const [rows, n] = await Promise.all([
      prisma.stockMovement.findMany({ where: { type: 'PURCHASE', expiryDate: { not: null, lte: until } }, orderBy: { expiryDate: 'asc' }, take: 200 }), names(),
    ]);
    res.json(rows.map((m) => ({ ...movementJson(m, n), expired: m.expiryDate < new Date() })));
  }));

  // ---- Adjustments and wastage: one ledger row each ----
  async function postMovement(req, { outletId, ingredientId, qty, type, reason, note, unitCost }) {
    return prisma.$transaction(async (tx) => {
      if (qty < 0) {
        const have = stockOf(await onHand(tx, { outletId, ingredientIds: [ingredientId] }), outletId, ingredientId);
        if (have + qty < 0) throw new BadRequest(`Only ${have} in stock. Cannot take out ${-qty}.`);
      }
      return tx.stockMovement.create({ data: { outletId, ingredientId, qty, type, reason, note, unitCost, ...who(req) } });
    });
  }

  app.post('/api/stock/adjustments', needs('stock_adjustments.create'), route(async (req, res) => {
    const b = req.body || {};
    const outlet = await outletOr400(b.outletId);
    const ingredient = await ingredientOr400(b.ingredientId);
    const reason = String(b.reason || 'CORRECTION').toUpperCase();
    if (!ADJUST_REASONS.includes(reason)) throw new BadRequest('Choose a reason.');
    const mode = String(b.mode || 'ADD').toUpperCase();
    let qty;
    if (mode === 'SET') {
      const target = round(Number(b.qty));
      if (!(target >= 0)) throw new BadRequest('The new quantity must be 0 or more.');
      qty = round(target - stockOf(await onHand(prisma, { outletId: outlet.id, ingredientIds: [ingredient.id] }), outlet.id, ingredient.id));
      if (qty === 0) throw new BadRequest('Stock already matches this quantity.');
    } else if (mode === 'ADD' || mode === 'REMOVE') {
      qty = qtyOf(b.qty) * (mode === 'REMOVE' ? -1 : 1);
    } else throw new BadRequest('Choose add, remove or set.');
    const row = await postMovement(req, { outletId: outlet.id, ingredientId: ingredient.id, qty, type: 'ADJUSTMENT', reason, note: text(b.note, 300) || null, unitCost: num(ingredient.costPerUnit) });
    await audit(prisma, req, { action: 'STOCK_ADJUSTED', entity: 'Ingredient', entityId: ingredient.id, details: { outlet: outlet.code, qty, reason } });
    res.status(201).json(movementJson(row, await names()));
  }));

  app.post('/api/stock/wastage', needs('wastage.create'), route(async (req, res) => {
    const b = req.body || {};
    const outlet = await outletOr400(b.outletId);
    const ingredient = await ingredientOr400(b.ingredientId);
    const reason = String(b.reason || '').toUpperCase();
    if (!WASTAGE_REASONS.includes(reason)) throw new BadRequest('Choose why it was wasted.');
    const row = await postMovement(req, { outletId: outlet.id, ingredientId: ingredient.id, qty: -qtyOf(b.qty), type: 'WASTAGE', reason, note: text(b.note, 300) || null, unitCost: num(ingredient.costPerUnit) });
    await audit(prisma, req, { action: 'STOCK_WASTAGE', entity: 'Ingredient', entityId: ingredient.id, details: { outlet: outlet.code, qty: num(row.qty), reason } });
    res.status(201).json(movementJson(row, await names()));
  }));

  // ---- Transfers between outlets ----
  const transferJson = (t, n) => ({
    id: t.id, number: `TR-${String(t.id).padStart(4, '0')}`, createdAt: t.createdAt, note: t.note || '', username: t.username || '',
    fromOutletId: t.fromOutletId, from: n.outlets.get(t.fromOutletId) || '', toOutletId: t.toOutletId, to: n.outlets.get(t.toOutletId) || '',
    lines: (t.lines || []).map((l) => ({ ingredientId: l.ingredientId, ingredient: n.ingredients.get(l.ingredientId)?.name || '', unit: n.ingredients.get(l.ingredientId)?.unit || '', qty: num(l.qty) })),
  });

  app.get('/api/stock/transfers', viewStock, route(async (req, res) => {
    const [rows, n] = await Promise.all([prisma.stockTransfer.findMany({ orderBy: { id: 'desc' }, take: 100, include: { lines: true } }), names()]);
    res.json(rows.map((t) => transferJson(t, n)));
  }));

  app.post('/api/stock/transfers', needs('stock_transfers.create'), route(async (req, res) => {
    const b = req.body || {};
    const from = await outletOr400(b.fromOutletId);
    const to = await outletOr400(b.toOutletId);
    if (from.id === to.id) throw new BadRequest('Choose two different outlets.');
    const wanted = new Map();
    for (const l of Array.isArray(b.lines) ? b.lines : []) {
      const id = Number(l.ingredientId);
      if (!Number.isInteger(id) || id <= 0) throw new BadRequest('Choose an ingredient on every line.');
      wanted.set(id, round((wanted.get(id) || 0) + qtyOf(l.qty)));
    }
    if (wanted.size === 0) throw new BadRequest('Add at least one ingredient.');
    const ingredients = await prisma.ingredient.findMany({ where: { id: { in: [...wanted.keys()] } } });
    if (ingredients.length !== wanted.size) throw new BadRequest('An ingredient no longer exists.');
    const transfer = await prisma.$transaction(async (tx) => {
      const stock = await onHand(tx, { outletId: from.id, ingredientIds: [...wanted.keys()] });
      for (const i of ingredients) {
        const have = stockOf(stock, from.id, i.id);
        if (have < wanted.get(i.id)) throw new BadRequest(`${i.name}: only ${have} ${i.unit} at ${from.name}.`);
      }
      const t = await tx.stockTransfer.create({ data: { fromOutletId: from.id, toOutletId: to.id, note: text(b.note, 300) || null, username: req.user?.username ?? null } });
      for (const i of ingredients) {
        const qty = wanted.get(i.id);
        await tx.stockTransferLine.create({ data: { transferId: t.id, ingredientId: i.id, qty } });
        const common = { ingredientId: i.id, refType: 'TRANSFER', refId: t.id, unitCost: num(i.costPerUnit), ...who(req) };
        await tx.stockMovement.create({ data: { ...common, outletId: from.id, qty: -qty, type: 'TRANSFER_OUT', note: `To ${to.name}` } });
        await tx.stockMovement.create({ data: { ...common, outletId: to.id, qty, type: 'TRANSFER_IN', note: `From ${from.name}` } });
      }
      return tx.stockTransfer.findUnique({ where: { id: t.id }, include: { lines: true } });
    });
    await audit(prisma, req, { action: 'STOCK_TRANSFER', entity: 'StockTransfer', entityId: transfer.id, details: { from: from.code, to: to.code, lines: wanted.size } });
    res.status(201).json(transferJson(transfer, await names()));
  }));

  // ---- Stock counts ----
  const countJson = (c, n) => ({
    id: c.id, number: `SC-${String(c.id).padStart(4, '0')}`, outletId: c.outletId, outlet: n.outlets.get(c.outletId) || '', status: c.status, note: c.note || '',
    username: c.username || '', createdAt: c.createdAt, postedAt: c.postedAt || null,
    lines: (c.lines || []).map((l) => {
      const i = n.ingredients.get(l.ingredientId);
      return { ingredientId: l.ingredientId, name: i?.name || '', unit: i?.unit || '', category: i?.category || '', systemQty: num(l.systemQty), countedQty: l.countedQty == null ? null : num(l.countedQty) };
    }).sort((a, b) => a.name.localeCompare(b.name)),
  });

  app.get('/api/stock/counts', viewStock, route(async (req, res) => {
    const [rows, n] = await Promise.all([prisma.stockCount.findMany({ orderBy: { id: 'desc' }, take: 100, include: { lines: true } }), names()]);
    res.json(rows.map((c) => { const j = countJson(c, n); return { ...j, lines: undefined, items: j.lines.length, counted: j.lines.filter((l) => l.countedQty != null).length }; }));
  }));

  app.get('/api/stock/counts/:id', viewStock, route(async (req, res) => {
    const c = await prisma.stockCount.findUnique({ where: { id: Number(req.params.id) || 0 }, include: { lines: true } });
    if (!c) throw new BadRequest('Stock count not found.');
    res.json(countJson(c, await names()));
  }));

  app.post('/api/stock/counts', needs('stock_count.create'), route(async (req, res) => {
    const outlet = await outletOr400(req.body?.outletId);
    const open = await prisma.stockCount.findFirst({ where: { outletId: outlet.id, status: 'DRAFT' } });
    if (open) throw new BadRequest(`There is already an open count for ${outlet.name} (SC-${String(open.id).padStart(4, '0')}). Finish or post it first.`);
    const [ingredients, stock] = await Promise.all([prisma.ingredient.findMany({ where: { isActive: true } }), onHand(prisma, { outletId: outlet.id })]);
    const c = await prisma.$transaction(async (tx) => {
      const head = await tx.stockCount.create({ data: { outletId: outlet.id, note: text(req.body?.note, 300) || null, username: req.user?.username ?? null } });
      for (const i of ingredients) await tx.stockCountLine.create({ data: { countId: head.id, ingredientId: i.id, systemQty: stockOf(stock, outlet.id, i.id) } });
      return tx.stockCount.findUnique({ where: { id: head.id }, include: { lines: true } });
    });
    res.status(201).json(countJson(c, await names()));
  }));

  // Saves what has been counted so far (a line left empty is "not counted" and is not touched when posting).
  app.put('/api/stock/counts/:id', needs('stock_count.create'), route(async (req, res) => {
    const id = Number(req.params.id) || 0;
    const c = await prisma.stockCount.findUnique({ where: { id }, include: { lines: true } });
    if (!c) throw new BadRequest('Stock count not found.');
    if (c.status !== 'DRAFT') throw new BadRequest('This count is already posted.');
    const lines = Array.isArray(req.body?.lines) ? req.body.lines : [];
    await prisma.$transaction(async (tx) => {
      for (const l of lines) {
        const line = c.lines.find((x) => x.ingredientId === Number(l.ingredientId));
        if (!line) continue;
        const counted = l.countedQty === '' || l.countedQty == null ? null : round(Number(l.countedQty));
        if (counted !== null && !(counted >= 0)) throw new BadRequest('A counted quantity must be 0 or more.');
        await tx.stockCountLine.update({ where: { id: line.id }, data: { countedQty: counted } });
      }
      if ('note' in (req.body || {})) await tx.stockCount.update({ where: { id }, data: { note: text(req.body.note, 300) || null } });
    });
    res.json(countJson(await prisma.stockCount.findUnique({ where: { id }, include: { lines: true } }), await names()));
  }));

  // Posting moves the difference between what was counted and what the system has *now* into stock.
  app.post('/api/stock/counts/:id/post', needs('stock_count.create'), route(async (req, res) => {
    const id = Number(req.params.id) || 0;
    const result = await prisma.$transaction(async (tx) => {
      const c = await tx.stockCount.findUnique({ where: { id }, include: { lines: true } });
      if (!c) throw new BadRequest('Stock count not found.');
      if (c.status !== 'DRAFT') throw new BadRequest('This count is already posted.');
      const counted = c.lines.filter((l) => l.countedQty != null);
      if (counted.length === 0) throw new BadRequest('Count at least one ingredient first.');
      const stock = await onHand(tx, { outletId: c.outletId, ingredientIds: counted.map((l) => l.ingredientId) });
      const ingredients = new Map((await tx.ingredient.findMany({ where: { id: { in: counted.map((l) => l.ingredientId) } } })).map((i) => [i.id, i]));
      let changed = 0;
      for (const l of counted) {
        const diff = round(num(l.countedQty) - stockOf(stock, c.outletId, l.ingredientId));
        if (diff === 0) continue;
        changed += 1;
        await tx.stockMovement.create({
          data: { outletId: c.outletId, ingredientId: l.ingredientId, qty: diff, type: 'COUNT', refType: 'COUNT', refId: c.id, unitCost: num(ingredients.get(l.ingredientId)?.costPerUnit), reason: diff > 0 ? 'FOUND' : 'LOST', ...who(req) },
        });
      }
      await tx.stockCount.update({ where: { id }, data: { status: 'POSTED', postedAt: new Date() } });
      return { count: await tx.stockCount.findUnique({ where: { id }, include: { lines: true } }), changed };
    });
    await audit(prisma, req, { action: 'STOCK_COUNT_POSTED', entity: 'StockCount', entityId: id, details: { changed: result.changed } });
    res.json({ ...countJson(result.count, await names()), changed: result.changed });
  }));
}
