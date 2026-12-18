import { BadRequest } from './errors.js';
import { audit, needs, needsAny } from './permissions.js';
import { onHand, stockOf } from './inventory.js';

const round = (n, d = 3) => Math.round(n * 10 ** d) / 10 ** d;
const num = (v) => Number(v ?? 0);
const text = (value, max) => String(value ?? '').trim().slice(0, max);
const pad = (prefix, id) => `${prefix}-${String(id).padStart(4, '0')}`;

// Finished-goods stock per "outletId:productId".
export async function finishedOnHand(db, { outletId, productIds } = {}) {
  const where = {};
  if (outletId) where.outletId = outletId;
  if (productIds) where.productId = { in: productIds };
  const rows = await db.finishedMovement.groupBy({ by: ['outletId', 'productId'], where, _sum: { qty: true } });
  return new Map(rows.map((r) => [`${r.outletId}:${r.productId}`, round(num(r._sum.qty))]));
}
const finishedOf = (map, outletId, productId) => map.get(`${outletId}:${productId}`) ?? 0;

// What one batch of `qty` units of a product needs, from its recipe (gross quantity after yield).
export function recipeNeeds(recipe, qty) {
  return recipe.map((r) => ({ ingredientId: r.ingredientId, qty: round((num(r.standardQty) * 100 / (num(r.yieldPercent) || 100)) * qty) })).filter((m) => m.qty > 0);
}

export function kitchenRoutes(app, prisma, route) {
  const who = (req) => ({ userId: req.user?.id ?? null, username: req.user?.username ?? null });
  const mainOutletId = async () => (await prisma.outlet.findFirst({ where: { isMain: true }, select: { id: true } }))?.id ?? null;
  const names = async () => {
    const [outlets, products, ingredients] = await Promise.all([prisma.outlet.findMany(), prisma.product.findMany(), prisma.ingredient.findMany()]);
    return { outlets: new Map(outlets.map((o) => [o.id, o.name])), products: new Map(products.map((p) => [p.id, p])), ingredients: new Map(ingredients.map((i) => [i.id, i])) };
  };
  const outletOr400 = async (value, fallback) => {
    const id = Number(value) || fallback;
    const row = id ? await prisma.outlet.findUnique({ where: { id } }) : null;
    if (!row) throw new BadRequest('Choose an outlet.');
    if (!row.isActive) throw new BadRequest(`${row.name} is switched off.`);
    return row;
  };
  const productOr400 = async (value) => {
    const id = Number(value);
    const row = Number.isInteger(id) && id > 0 ? await prisma.product.findUnique({ where: { id }, include: { recipe: true } }) : null;
    if (!row) throw new BadRequest('Choose a product.');
    return row;
  };
  const dateOr400 = (value, what) => {
    const d = new Date(value);
    if (!value || Number.isNaN(d.getTime())) throw new BadRequest(`Enter ${what}.`);
    return d;
  };
  const qtyOf = (v, what = 'Quantity') => {
    const q = round(Number(v));
    if (!(q > 0) || q > 1_000_000) throw new BadRequest(`${what} must be more than 0.`);
    return q;
  };
  const productLines = async (raw) => {
    const merged = new Map();
    for (const l of Array.isArray(raw) ? raw : []) {
      const id = Number(l.productId);
      if (!Number.isInteger(id) || id <= 0) throw new BadRequest('Choose a product on every line.');
      merged.set(id, round((merged.get(id) || 0) + qtyOf(l.qty)));
    }
    if (merged.size === 0) throw new BadRequest('Add at least one product.');
    const found = await prisma.product.findMany({ where: { id: { in: [...merged.keys()] } } });
    if (found.length !== merged.size) throw new BadRequest('A product no longer exists.');
    return [...merged].map(([productId, qty]) => ({ productId, qty }));
  };
  const lineName = (l, n) => ({ productId: l.productId, product: n.products.get(l.productId)?.name || '', qty: num(l.qty) });

  const readKitchen = needsAny('outlet_requirements.view', 'production.view', 'rm_consumption.view', 'batch_costing.view', 'quality_control.view', 'distribution.view', 'sub_kitchen.view');

  // ============ Outlet requirements ============
  const reqJson = (r, n) => ({
    id: r.id, number: pad('REQ', r.id), outletId: r.outletId, outlet: n.outlets.get(r.outletId) || '', requiredDate: r.requiredDate, status: r.status, note: r.note || '', username: r.username || '', createdAt: r.createdAt,
    lines: (r.lines || []).map((l) => ({ ...lineName(l, n), sentQty: num(l.sentQty), remaining: round(num(l.qty) - num(l.sentQty)) })),
  });
  const loadReq = (id) => prisma.outletRequirement.findUnique({ where: { id }, include: { lines: true } });

  app.get('/api/kitchen/requirements', readKitchen, route(async (req, res) => {
    const where = req.query.status ? { status: { in: String(req.query.status).toUpperCase().split(',').slice(0, 5) } } : {};
    const [rows, n] = await Promise.all([prisma.outletRequirement.findMany({ where, orderBy: { id: 'desc' }, take: 200, include: { lines: true } }), names()]);
    res.json(rows.map((r) => reqJson(r, n)));
  }));

  // What the kitchen still has to make: open requirements minus what is already in finished stock at the kitchen.
  app.get('/api/kitchen/plan', readKitchen, route(async (req, res) => {
    const [rows, n, kitchenId] = await Promise.all([prisma.outletRequirement.findMany({ where: { status: { in: ['OPEN', 'PARTIAL'] } }, include: { lines: true } }), names(), mainOutletId()]);
    const need = new Map();
    for (const r of rows) for (const l of r.lines) need.set(l.productId, round((need.get(l.productId) || 0) + num(l.qty) - num(l.sentQty)));
    const have = await finishedOnHand(prisma, { outletId: kitchenId });
    const planned = await prisma.productionBatch.findMany({ where: { status: 'PLANNED', kind: 'CENTRAL' } });
    res.json([...need].map(([productId, required]) => {
      const inStock = finishedOf(have, kitchenId, productId);
      const inPlan = round(planned.filter((b) => b.productId === productId).reduce((s, b) => s + num(b.plannedQty), 0));
      return { productId, product: n.products.get(productId)?.name || '', required, inStock, planned: inPlan, toProduce: Math.max(0, round(required - inStock - inPlan)) };
    }).sort((a, b) => b.toProduce - a.toProduce));
  }));

  app.post('/api/kitchen/requirements', needs('outlet_requirements.create'), route(async (req, res) => {
    const b = req.body || {};
    const outlet = await outletOr400(b.outletId, req.user?.outletId || (await mainOutletId()));
    const lines = await productLines(b.lines);
    const created = await prisma.$transaction(async (tx) => {
      const r = await tx.outletRequirement.create({ data: { outletId: outlet.id, requiredDate: dateOr400(b.requiredDate, 'the date it is needed'), note: text(b.note, 300) || null, username: req.user?.username ?? null } });
      for (const l of lines) await tx.requirementLine.create({ data: { requirementId: r.id, productId: l.productId, qty: l.qty } });
      return tx.outletRequirement.findUnique({ where: { id: r.id }, include: { lines: true } });
    });
    await audit(prisma, req, { action: 'KITCHEN_REQUIREMENT_CREATED', entity: 'OutletRequirement', entityId: created.id, details: { outlet: outlet.code, lines: lines.length } });
    res.status(201).json(reqJson(created, await names()));
  }));

  app.post('/api/kitchen/requirements/:id/cancel', needs('outlet_requirements.create'), route(async (req, res) => {
    const id = Number(req.params.id) || 0;
    const r = await loadReq(id);
    if (!r) throw new BadRequest('Requirement not found.');
    if (r.status !== 'OPEN') throw new BadRequest('Only a requirement that nothing has been sent for can be cancelled.');
    await prisma.outletRequirement.update({ where: { id }, data: { status: 'CANCELLED' } });
    res.json(reqJson(await loadReq(id), await names()));
  }));

  // ============ Production batches ============
  const batchJson = (b, n) => {
    const passed = num(b.passedQty);
    const mats = (b.materials || []).map((m) => ({ ingredientId: m.ingredientId, ingredient: n.ingredients.get(m.ingredientId)?.name || '', unit: n.ingredients.get(m.ingredientId)?.unit || '', qty: num(m.qty), unitCost: num(m.unitCost), total: round(num(m.qty) * num(m.unitCost)) }));
    const cost = num(b.materialCost);
    return {
      id: b.id, batchNo: b.batchNo, kind: b.kind, outletId: b.outletId, outlet: n.outlets.get(b.outletId) || '', productId: b.productId, product: n.products.get(b.productId)?.name || '',
      plannedQty: num(b.plannedQty), producedQty: num(b.producedQty), passedQty: passed, rejectedQty: num(b.rejectedQty), status: b.status, qcStatus: b.qcStatus, qcNote: b.qcNote || '',
      materialCost: cost, costPerUnit: passed > 0 ? round(cost / passed, 5) : num(b.producedQty) > 0 ? round(cost / num(b.producedQty), 5) : 0,
      yieldPercent: num(b.plannedQty) > 0 && b.status === 'COMPLETED' ? round((num(b.producedQty) / num(b.plannedQty)) * 100, 1) : null,
      note: b.note || '', username: b.username || '', createdAt: b.createdAt, completedAt: b.completedAt || null, checkedAt: b.checkedAt || null, materials: mats,
    };
  };
  const loadBatch = (id) => prisma.productionBatch.findUnique({ where: { id }, include: { materials: true } });

  app.get('/api/kitchen/batches', readKitchen, route(async (req, res) => {
    const where = {};
    if (req.query.kind) where.kind = String(req.query.kind).toUpperCase();
    if (req.query.status) where.status = String(req.query.status).toUpperCase();
    if (req.query.qc) where.qcStatus = String(req.query.qc).toUpperCase();
    if (Number(req.query.outletId)) where.outletId = Number(req.query.outletId);
    const [rows, n] = await Promise.all([prisma.productionBatch.findMany({ where, orderBy: { id: 'desc' }, take: 300, include: { materials: true } }), names()]);
    res.json(rows.map((b) => batchJson(b, n)));
  }));

  async function createBatch(req, res, kind, permission) {
    const b = req.body || {};
    const outlet = kind === 'LOCAL' ? await outletOr400(b.outletId, req.user?.outletId || (await mainOutletId())) : await outletOr400(await mainOutletId());
    const product = await productOr400(b.productId);
    if (product.recipe.length === 0) throw new BadRequest(`${product.name} has no recipe yet. Add one under Masters > Recipes.`);
    const plannedQty = qtyOf(b.plannedQty, 'Planned quantity');
    const created = await prisma.$transaction(async (tx) => {
      const seq = (await tx.productionBatch.findMany({ where: { kind } })).length + 1;
      const row = await tx.productionBatch.create({ data: { batchNo: `${kind === 'LOCAL' ? 'LB' : 'B'}-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${String(seq).padStart(3, '0')}`, kind, outletId: outlet.id, productId: product.id, plannedQty, note: text(b.note, 300) || null, username: req.user?.username ?? null } });
      return tx.productionBatch.findUnique({ where: { id: row.id }, include: { materials: true } });
    });
    await audit(prisma, req, { action: 'BATCH_PLANNED', entity: 'ProductionBatch', entityId: created.id, details: { product: product.name, plannedQty, kind } });
    const n = await names();
    res.status(201).json({ ...batchJson(created, n), needs: recipeNeeds(product.recipe, plannedQty).map((m) => ({ ...m, ingredient: n.ingredients.get(m.ingredientId)?.name || '', unit: n.ingredients.get(m.ingredientId)?.unit || '' })) });
  }
  app.post('/api/kitchen/batches', needs('production.create'), route((req, res) => createBatch(req, res, 'CENTRAL')));
  app.post('/api/kitchen/local-batches', needs('sub_kitchen.create'), route((req, res) => createBatch(req, res, 'LOCAL')));

  // What completing a batch would use, against what the outlet has.
  app.get('/api/kitchen/batches/:id/needs', readKitchen, route(async (req, res) => {
    const b = await loadBatch(Number(req.params.id) || 0);
    if (!b) throw new BadRequest('Batch not found.');
    const product = await prisma.product.findUnique({ where: { id: b.productId }, include: { recipe: true } });
    const qty = round(Number(req.query.qty) || num(b.plannedQty));
    const [needed, stock, n] = await Promise.all([Promise.resolve(recipeNeeds(product.recipe, qty)), onHand(prisma, { outletId: b.outletId }), names()]);
    res.json(needed.map((m) => ({ ...m, ingredient: n.ingredients.get(m.ingredientId)?.name || '', unit: n.ingredients.get(m.ingredientId)?.unit || '', onHand: stockOf(stock, b.outletId, m.ingredientId) })));
  }));

  // Completing: the materials leave stock (at average cost) and the output is recorded. A central batch then waits for QC.
  app.post('/api/kitchen/batches/:id/complete', needsAny('production.create', 'sub_kitchen.create'), route(async (req, res) => {
    const id = Number(req.params.id) || 0;
    const producedQty = qtyOf(req.body?.producedQty, 'Produced quantity');
    const done = await prisma.$transaction(async (tx) => {
      const b = await tx.productionBatch.findUnique({ where: { id }, include: { materials: true } });
      if (!b) throw new BadRequest('Batch not found.');
      if (b.status !== 'PLANNED') throw new BadRequest('This batch is already finished or cancelled.');
      if (b.kind === 'LOCAL' ? !req.permissions?.has('sub_kitchen.create') : !req.permissions?.has('production.create')) throw new BadRequest('You do not have permission for this kind of batch.');
      const product = await tx.product.findUnique({ where: { id: b.productId }, include: { recipe: true } });
      // Actual materials may be typed in; otherwise the recipe decides.
      let used = recipeNeeds(product.recipe, producedQty);
      if (Array.isArray(req.body?.materials) && req.body.materials.length > 0) {
        used = req.body.materials.map((m) => ({ ingredientId: Number(m.ingredientId), qty: qtyOf(m.qty, 'Material quantity') }));
        if (new Set(used.map((m) => m.ingredientId)).size !== used.length) throw new BadRequest('An ingredient appears twice.');
      }
      const ingredients = new Map((await tx.ingredient.findMany({ where: { id: { in: used.map((m) => m.ingredientId) } } })).map((i) => [i.id, i]));
      if (ingredients.size !== used.length) throw new BadRequest('An ingredient no longer exists.');
      const stock = await onHand(tx, { outletId: b.outletId, ingredientIds: used.map((m) => m.ingredientId) });
      for (const m of used) {
        const have = stockOf(stock, b.outletId, m.ingredientId);
        if (have < m.qty) throw new BadRequest(`${ingredients.get(m.ingredientId).name}: need ${m.qty} ${ingredients.get(m.ingredientId).unit}, only ${have} in stock.`);
      }
      let cost = 0;
      for (const m of used) {
        const unitCost = num(ingredients.get(m.ingredientId).costPerUnit);
        cost += m.qty * unitCost;
        await tx.batchMaterial.create({ data: { batchId: b.id, ingredientId: m.ingredientId, qty: m.qty, unitCost } });
        await tx.stockMovement.create({ data: { outletId: b.outletId, ingredientId: m.ingredientId, qty: -m.qty, type: 'CONSUMPTION', unitCost, reason: 'PRODUCTION', refType: 'BATCH', refId: b.id, note: b.batchNo, ...who(req) } });
      }
      const local = b.kind === 'LOCAL';
      await tx.productionBatch.update({ where: { id }, data: { status: 'COMPLETED', producedQty, materialCost: round(cost), completedAt: new Date(), ...(local ? { qcStatus: 'PASSED', passedQty: producedQty, checkedAt: new Date() } : {}) } });
      if (local) await tx.finishedMovement.create({ data: { outletId: b.outletId, productId: b.productId, qty: producedQty, type: 'PRODUCTION', unitCost: round(cost / producedQty, 5), refType: 'BATCH', refId: b.id, username: req.user?.username ?? null } });
      return tx.productionBatch.findUnique({ where: { id }, include: { materials: true } });
    });
    await audit(prisma, req, { action: 'BATCH_COMPLETED', entity: 'ProductionBatch', entityId: id, details: { producedQty } });
    res.json(batchJson(done, await names()));
  }));

  app.post('/api/kitchen/batches/:id/cancel', needsAny('production.create', 'sub_kitchen.create'), route(async (req, res) => {
    const id = Number(req.params.id) || 0;
    const b = await loadBatch(id);
    if (!b) throw new BadRequest('Batch not found.');
    if (b.status !== 'PLANNED') throw new BadRequest('Only a batch that has not been made yet can be cancelled.');
    await prisma.productionBatch.update({ where: { id }, data: { status: 'CANCELLED' } });
    res.json(batchJson(await loadBatch(id), await names()));
  }));

  // Quality check: what passed goes into finished stock at the kitchen, what failed is a loss.
  app.post('/api/kitchen/batches/:id/qc', needs('quality_control.create'), route(async (req, res) => {
    const id = Number(req.params.id) || 0;
    const done = await prisma.$transaction(async (tx) => {
      const b = await tx.productionBatch.findUnique({ where: { id } });
      if (!b) throw new BadRequest('Batch not found.');
      if (b.status !== 'COMPLETED' || b.qcStatus !== 'PENDING') throw new BadRequest('This batch is not waiting for a quality check.');
      const passed = round(Number(req.body?.passedQty ?? 0));
      const rejected = round(Number(req.body?.rejectedQty ?? 0));
      if (!(passed >= 0) || !(rejected >= 0)) throw new BadRequest('Quantities must be 0 or more.');
      if (round(passed + rejected) !== round(num(b.producedQty))) throw new BadRequest(`Passed and rejected must add up to ${num(b.producedQty)} (what was made).`);
      if (rejected > 0 && !text(req.body?.note, 300)) throw new BadRequest('Say why some of it was rejected.');
      const qcStatus = rejected === 0 ? 'PASSED' : passed === 0 ? 'FAILED' : 'PARTIAL';
      await tx.productionBatch.update({ where: { id }, data: { qcStatus, passedQty: passed, rejectedQty: rejected, qcNote: text(req.body?.note, 300) || null, checkedAt: new Date() } });
      if (passed > 0) await tx.finishedMovement.create({ data: { outletId: b.outletId, productId: b.productId, qty: passed, type: 'PRODUCTION', unitCost: round(num(b.materialCost) / passed, 5), refType: 'BATCH', refId: b.id, username: req.user?.username ?? null } });
      return tx.productionBatch.findUnique({ where: { id }, include: { materials: true } });
    });
    await audit(prisma, req, { action: 'BATCH_QC', entity: 'ProductionBatch', entityId: id, details: { qcStatus: done.qcStatus } });
    res.json(batchJson(done, await names()));
  }));

  // ============ Raw material consumption (a report) ============
  app.get('/api/kitchen/consumption', needsAny('rm_consumption.view', 'batch_costing.view'), route(async (req, res) => {
    const where = { type: 'CONSUMPTION' };
    if (Number(req.query.outletId)) where.outletId = Number(req.query.outletId);
    const [moves, n] = await Promise.all([prisma.stockMovement.findMany({ where, orderBy: { id: 'desc' }, take: 2000 }), names()]);
    const since = req.query.days ? Date.now() - Number(req.query.days) * 86_400_000 : 0;
    const rows = new Map();
    for (const m of moves) {
      if (new Date(m.createdAt).getTime() < since) continue;
      const k = `${m.outletId}:${m.ingredientId}`;
      const i = n.ingredients.get(m.ingredientId);
      const cur = rows.get(k) || { outletId: m.outletId, outlet: n.outlets.get(m.outletId) || '', ingredientId: m.ingredientId, ingredient: i?.name || '', unit: i?.unit || '', qty: 0, cost: 0, batches: new Set() };
      cur.qty = round(cur.qty - num(m.qty)); cur.cost = round(cur.cost - num(m.qty) * num(m.unitCost)); if (m.refType === 'BATCH') cur.batches.add(m.refId);
      rows.set(k, cur);
    }
    const list = [...rows.values()].map((r) => ({ ...r, batches: r.batches.size })).sort((a, b) => b.cost - a.cost);
    res.json({ rows: list, totalCost: round(list.reduce((s, r) => s + r.cost, 0)) });
  }));

  // ============ Finished stock and distribution ============
  app.get('/api/kitchen/finished-stock', readKitchen, route(async (req, res) => {
    const [stock, n, outlets] = await Promise.all([finishedOnHand(prisma), names(), prisma.outlet.findMany({ where: { isActive: true }, orderBy: [{ isMain: 'desc' }, { name: 'asc' }] })]);
    const products = new Map();
    for (const [k, q] of stock) { const pid = Number(k.split(':')[1]); products.set(pid, true); }
    res.json({
      outlets: outlets.map((o) => ({ id: o.id, name: o.name })),
      rows: [...products.keys()].map((pid) => {
        const perOutlet = Object.fromEntries(outlets.map((o) => [o.id, finishedOf(stock, o.id, pid)]));
        return { productId: pid, product: n.products.get(pid)?.name || '', perOutlet, total: round(Object.values(perOutlet).reduce((s, q) => s + q, 0)) };
      }).filter((r) => r.total !== 0).sort((a, b) => a.product.localeCompare(b.product)),
    });
  }));

  const distJson = (d, n) => ({
    id: d.id, number: pad('DST', d.id), fromOutletId: d.fromOutletId, from: n.outlets.get(d.fromOutletId) || '', toOutletId: d.toOutletId, to: n.outlets.get(d.toOutletId) || '',
    requirementId: d.requirementId || null, requirement: d.requirementId ? pad('REQ', d.requirementId) : '', status: d.status, note: d.note || '', username: d.username || '', receivedBy: d.receivedBy || '',
    createdAt: d.createdAt, receivedAt: d.receivedAt || null, lines: (d.lines || []).map((l) => ({ ...lineName(l, n), unitCost: num(l.unitCost) })),
  });

  app.get('/api/kitchen/distributions', readKitchen, route(async (req, res) => {
    const [rows, n] = await Promise.all([prisma.distribution.findMany({ orderBy: { id: 'desc' }, take: 200, include: { lines: true } }), names()]);
    res.json(rows.map((d) => distJson(d, n)));
  }));

  // Sending takes finished goods out of the kitchen straight away; the outlet confirms when it arrives.
  app.post('/api/kitchen/distributions', needs('distribution.create'), route(async (req, res) => {
    const b = req.body || {};
    const from = await outletOr400(b.fromOutletId, await mainOutletId());
    const to = await outletOr400(b.toOutletId);
    if (from.id === to.id) throw new BadRequest('Choose two different outlets.');
    const lines = await productLines(b.lines);
    let requirement = null;
    if (b.requirementId) {
      requirement = await loadReq(Number(b.requirementId) || 0);
      if (!requirement) throw new BadRequest('Requirement not found.');
      if (requirement.outletId !== to.id) throw new BadRequest('That requirement belongs to another outlet.');
      if (!['OPEN', 'PARTIAL'].includes(requirement.status)) throw new BadRequest('That requirement is already closed.');
      for (const l of lines) {
        const rl = requirement.lines.find((x) => x.productId === l.productId);
        if (!rl) throw new BadRequest('A product is not on that requirement.');
        if (l.qty > round(num(rl.qty) - num(rl.sentQty)) + 1e-9) throw new BadRequest(`More than the ${round(num(rl.qty) - num(rl.sentQty))} still needed.`);
      }
    }
    const created = await prisma.$transaction(async (tx) => {
      const stock = await finishedOnHand(tx, { outletId: from.id, productIds: lines.map((l) => l.productId) });
      const costs = new Map();
      for (const m of await tx.finishedMovement.findMany({ where: { outletId: from.id, type: 'PRODUCTION' } })) costs.set(m.productId, num(m.unitCost));
      const products = new Map((await tx.product.findMany({ where: { id: { in: lines.map((l) => l.productId) } } })).map((p) => [p.id, p]));
      for (const l of lines) {
        const have = finishedOf(stock, from.id, l.productId);
        if (have < l.qty) throw new BadRequest(`${products.get(l.productId).name}: only ${have} in stock at ${from.name}.`);
      }
      const d = await tx.distribution.create({ data: { fromOutletId: from.id, toOutletId: to.id, requirementId: requirement?.id ?? null, note: text(b.note, 300) || null, username: req.user?.username ?? null } });
      for (const l of lines) {
        const unitCost = costs.get(l.productId) || 0;
        await tx.distributionLine.create({ data: { distributionId: d.id, productId: l.productId, qty: l.qty, unitCost } });
        await tx.finishedMovement.create({ data: { outletId: from.id, productId: l.productId, qty: -l.qty, type: 'DISTRIBUTION_OUT', unitCost, refType: 'DISTRIBUTION', refId: d.id, username: req.user?.username ?? null } });
      }
      if (requirement) {
        for (const l of lines) { const rl = requirement.lines.find((x) => x.productId === l.productId); await tx.requirementLine.update({ where: { id: rl.id }, data: { sentQty: round(num(rl.sentQty) + l.qty) } }); }
        const fresh = await tx.outletRequirement.findUnique({ where: { id: requirement.id }, include: { lines: true } });
        const all = fresh.lines.every((l) => num(l.sentQty) >= num(l.qty) - 1e-9);
        await tx.outletRequirement.update({ where: { id: requirement.id }, data: { status: all ? 'FULFILLED' : 'PARTIAL' } });
      }
      return tx.distribution.findUnique({ where: { id: d.id }, include: { lines: true } });
    });
    await audit(prisma, req, { action: 'DISTRIBUTION_SENT', entity: 'Distribution', entityId: created.id, details: { from: from.code, to: to.code, lines: lines.length } });
    res.status(201).json(distJson(created, await names()));
  }));

  app.post('/api/kitchen/distributions/:id/receive', needs('distribution.create'), route(async (req, res) => {
    const id = Number(req.params.id) || 0;
    const done = await prisma.$transaction(async (tx) => {
      const d = await tx.distribution.findUnique({ where: { id }, include: { lines: true } });
      if (!d) throw new BadRequest('Distribution not found.');
      if (d.status !== 'DISPATCHED') throw new BadRequest('This delivery has already been received.');
      for (const l of d.lines) await tx.finishedMovement.create({ data: { outletId: d.toOutletId, productId: l.productId, qty: num(l.qty), type: 'DISTRIBUTION_IN', unitCost: num(l.unitCost), refType: 'DISTRIBUTION', refId: d.id, username: req.user?.username ?? null } });
      await tx.distribution.update({ where: { id }, data: { status: 'RECEIVED', receivedBy: req.user?.username ?? null, receivedAt: new Date() } });
      return tx.distribution.findUnique({ where: { id }, include: { lines: true } });
    });
    await audit(prisma, req, { action: 'DISTRIBUTION_RECEIVED', entity: 'Distribution', entityId: id });
    res.json(distJson(done, await names()));
  }));
}
