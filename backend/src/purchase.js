import { BadRequest } from './errors.js';
import { audit, needs, needsAny } from './permissions.js';
import { onHand, stockOf } from './inventory.js';

const round = (n, d = 3) => Math.round(n * 10 ** d) / 10 ** d;
const num = (v) => Number(v ?? 0);
const text = (value, max) => String(value ?? '').trim().slice(0, max);
const pad = (prefix, id) => `${prefix}-${String(id).padStart(4, '0')}`;
const DAY = 86_400_000;

export const requestStatuses = ['PENDING', 'APPROVED', 'REJECTED', 'ORDERED'];

export function purchaseRoutes(app, prisma, route) {
  const who = (req) => ({ userId: req.user?.id ?? null, username: req.user?.username ?? null });
  const mainOutletId = async () => (await prisma.outlet.findFirst({ where: { isMain: true }, select: { id: true } }))?.id ?? null;
  const names = async () => {
    const [outlets, ingredients, suppliers] = await Promise.all([prisma.outlet.findMany(), prisma.ingredient.findMany(), prisma.supplier.findMany()]);
    return { outlets: new Map(outlets.map((o) => [o.id, o.name])), ingredients: new Map(ingredients.map((i) => [i.id, i])), suppliers: new Map(suppliers.map((s) => [s.id, s])) };
  };
  const outletOr400 = async (value, fallback) => {
    const id = Number(value) || fallback;
    const row = id ? await prisma.outlet.findUnique({ where: { id } }) : null;
    if (!row) throw new BadRequest('Choose an outlet.');
    if (!row.isActive) throw new BadRequest(`${row.name} is switched off.`);
    return row;
  };
  const supplierOr400 = async (value) => {
    const id = Number(value);
    const row = Number.isInteger(id) && id > 0 ? await prisma.supplier.findUnique({ where: { id } }) : null;
    if (!row) throw new BadRequest('Choose a supplier.');
    if (!row.isActive) throw new BadRequest(`${row.name} is switched off.`);
    return row;
  };
  const dateOr = (value, what, required = false) => {
    if (value === undefined || value === null || value === '') { if (required) throw new BadRequest(`Enter ${what}.`); return null; }
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) throw new BadRequest(`${what} is not a valid date.`);
    return d;
  };
  // Lines: [{ ingredientId, qty, unitCost? , batchNo?, expiryDate? }]. Repeated ingredients are merged unless `keepBatches`.
  async function readLines(raw, { cost = false, keepBatches = false } = {}) {
    const lines = Array.isArray(raw) ? raw : [];
    if (lines.length === 0) throw new BadRequest('Add at least one ingredient.');
    if (lines.length > 200) throw new BadRequest('Too many lines.');
    const out = [];
    for (const l of lines) {
      const ingredientId = Number(l.ingredientId);
      const qty = round(Number(l.qty));
      if (!Number.isInteger(ingredientId) || ingredientId <= 0) throw new BadRequest('Choose an ingredient on every line.');
      if (!(qty > 0) || qty > 10_000_000) throw new BadRequest('Every quantity must be more than 0.');
      const line = { ingredientId, qty };
      if (cost) {
        const blank = cost === 'optional' && (l.unitCost === undefined || l.unitCost === null || l.unitCost === '');
        const unitCost = Number(l.unitCost);
        if (!blank && !(unitCost >= 0)) throw new BadRequest('Every cost must be 0 or more.');
        line.unitCost = blank ? null : round(unitCost, 5);
      }
      if (keepBatches) {
        line.batchNo = text(l.batchNo, 40) || null;
        line.expiryDate = dateOr(l.expiryDate, 'The expiry date');
      }
      const same = !keepBatches && out.find((x) => x.ingredientId === ingredientId && x.unitCost === line.unitCost);
      if (same) same.qty = round(same.qty + qty); else out.push(line);
    }
    const found = await prisma.ingredient.findMany({ where: { id: { in: [...new Set(out.map((l) => l.ingredientId))] } } });
    if (found.length !== new Set(out.map((l) => l.ingredientId)).size) throw new BadRequest('An ingredient no longer exists.');
    return { lines: out, ingredients: new Map(found.map((i) => [i.id, i])) };
  }
  const lineJson = (l, n) => {
    const i = n.ingredients.get(l.ingredientId);
    const unitCost = l.unitCost == null ? null : num(l.unitCost);
    return {
      ingredientId: l.ingredientId, ingredient: i?.name || '', unit: i?.unit || '', purchaseUnit: i?.purchaseUnit || '', factor: num(i?.factor) || 1,
      qty: num(l.qty), ...(unitCost == null ? {} : { unitCost, total: round(num(l.qty) * unitCost) }),
      ...(l.receivedQty == null ? {} : { receivedQty: num(l.receivedQty), remaining: round(num(l.qty) - num(l.receivedQty)) }),
      ...('batchNo' in l ? { batchNo: l.batchNo || '', expiryDate: l.expiryDate || null } : {}),
    };
  };
  const head = (x, n, extra = {}) => ({
    id: x.id, createdAt: x.createdAt, username: x.username || '', note: x.note || '',
    outletId: x.outletId, outlet: n.outlets.get(x.outletId) || '', ...(x.supplierId ? { supplierId: x.supplierId, supplier: n.suppliers.get(x.supplierId)?.name || '' } : {}), ...extra,
  });
  const sumTotal = (lines) => round(lines.reduce((s, l) => s + (l.total || 0), 0));

  // ============ Purchase requests ============
  const requestJson = (r, n) => ({ ...head(r, n, { number: pad('PR', r.id), status: r.status, neededBy: r.neededBy || null, decidedBy: r.decidedBy || '', decidedAt: r.decidedAt || null }), lines: (r.lines || []).map((l) => lineJson(l, n)) });

  app.get('/api/purchase/requests', needs('purchase_requests.view'), route(async (req, res) => {
    const where = req.query.status ? { status: String(req.query.status).toUpperCase() } : {};
    const [rows, n] = await Promise.all([prisma.purchaseRequest.findMany({ where, orderBy: { id: 'desc' }, take: 200, include: { lines: true } }), names()]);
    res.json(rows.map((r) => requestJson(r, n)));
  }));

  app.post('/api/purchase/requests', needs('purchase_requests.create'), route(async (req, res) => {
    const b = req.body || {};
    const outlet = await outletOr400(b.outletId, req.user?.outletId || (await mainOutletId()));
    const { lines } = await readLines(b.lines);
    const created = await prisma.$transaction(async (tx) => {
      const r = await tx.purchaseRequest.create({ data: { outletId: outlet.id, neededBy: dateOr(b.neededBy, 'The needed-by date'), note: text(b.note, 300) || null, username: req.user?.username ?? null } });
      for (const l of lines) await tx.purchaseRequestLine.create({ data: { requestId: r.id, ingredientId: l.ingredientId, qty: l.qty } });
      return tx.purchaseRequest.findUnique({ where: { id: r.id }, include: { lines: true } });
    });
    await audit(prisma, req, { action: 'PURCHASE_REQUEST_CREATED', entity: 'PurchaseRequest', entityId: created.id, details: { outlet: outlet.code, lines: lines.length } });
    res.status(201).json(requestJson(created, await names()));
  }));

  const decide = (to) => route(async (req, res) => {
    const id = Number(req.params.id) || 0;
    const r = await prisma.purchaseRequest.findUnique({ where: { id }, include: { lines: true } });
    if (!r) throw new BadRequest('Purchase request not found.');
    if (r.status !== 'PENDING') throw new BadRequest('This request has already been decided.');
    await prisma.purchaseRequest.update({ where: { id }, data: { status: to, decidedBy: req.user?.username ?? null, decidedAt: new Date() } });
    await audit(prisma, req, { action: `PURCHASE_REQUEST_${to}`, entity: 'PurchaseRequest', entityId: id });
    res.json(requestJson(await prisma.purchaseRequest.findUnique({ where: { id }, include: { lines: true } }), await names()));
  });
  app.post('/api/purchase/requests/:id/approve', needs('purchase_requests.approve'), decide('APPROVED'));
  app.post('/api/purchase/requests/:id/reject', needs('purchase_requests.approve'), decide('REJECTED'));

  // ============ Purchase orders ============
  const orderJson = (o, n) => {
    const lines = (o.lines || []).map((l) => lineJson(l, n));
    return { ...head(o, n, { number: pad('PO', o.id), status: o.status, expectedDate: o.expectedDate || null, approvedBy: o.approvedBy || '', requestId: o.requestId || null, request: o.requestId ? pad('PR', o.requestId) : '' }), lines, total: sumTotal(lines) };
  };
  const loadOrder = (id) => prisma.purchaseOrder.findUnique({ where: { id }, include: { lines: true } });

  app.get('/api/purchase/orders', needsAny('purchase_orders.view', 'grn.view'), route(async (req, res) => {
    const status = req.query.status ? { in: String(req.query.status).toUpperCase().split(',').slice(0, 6) } : undefined;
    const [rows, n] = await Promise.all([prisma.purchaseOrder.findMany({ where: status ? { status } : {}, orderBy: { id: 'desc' }, take: 200, include: { lines: true } }), names()]);
    res.json(rows.map((o) => orderJson(o, n)));
  }));

  app.post('/api/purchase/orders', needs('purchase_orders.create'), route(async (req, res) => {
    const b = req.body || {};
    const supplier = await supplierOr400(b.supplierId);
    let request = null;
    if (b.requestId) {
      request = await prisma.purchaseRequest.findUnique({ where: { id: Number(b.requestId) || 0 } });
      if (!request) throw new BadRequest('Purchase request not found.');
      if (request.status !== 'APPROVED') throw new BadRequest('Only an approved request can be turned into an order.');
    }
    const outlet = await outletOr400(b.outletId || request?.outletId, await mainOutletId());
    const { lines } = await readLines(b.lines, { cost: true });
    const created = await prisma.$transaction(async (tx) => {
      const o = await tx.purchaseOrder.create({ data: { supplierId: supplier.id, outletId: outlet.id, requestId: request?.id ?? null, expectedDate: dateOr(b.expectedDate, 'The expected date'), note: text(b.note, 300) || null, username: req.user?.username ?? null } });
      for (const l of lines) await tx.purchaseOrderLine.create({ data: { orderId: o.id, ingredientId: l.ingredientId, qty: l.qty, unitCost: l.unitCost } });
      if (request) await tx.purchaseRequest.update({ where: { id: request.id }, data: { status: 'ORDERED' } });
      return tx.purchaseOrder.findUnique({ where: { id: o.id }, include: { lines: true } });
    });
    await audit(prisma, req, { action: 'PURCHASE_ORDER_CREATED', entity: 'PurchaseOrder', entityId: created.id, details: { supplier: supplier.code, lines: lines.length } });
    res.status(201).json(orderJson(created, await names()));
  }));

  app.post('/api/purchase/orders/:id/approve', needs('purchase_orders.approve'), route(async (req, res) => {
    const id = Number(req.params.id) || 0;
    const o = await loadOrder(id);
    if (!o) throw new BadRequest('Purchase order not found.');
    if (o.status !== 'DRAFT') throw new BadRequest('Only a draft order can be approved.');
    await prisma.purchaseOrder.update({ where: { id }, data: { status: 'APPROVED', approvedBy: req.user?.username ?? null } });
    await audit(prisma, req, { action: 'PURCHASE_ORDER_APPROVED', entity: 'PurchaseOrder', entityId: id });
    res.json(orderJson(await loadOrder(id), await names()));
  }));

  app.post('/api/purchase/orders/:id/cancel', needs('purchase_orders.approve'), route(async (req, res) => {
    const id = Number(req.params.id) || 0;
    const o = await loadOrder(id);
    if (!o) throw new BadRequest('Purchase order not found.');
    if (!['DRAFT', 'APPROVED'].includes(o.status)) throw new BadRequest(o.status === 'CANCELLED' ? 'This order is already cancelled.' : 'Goods have already been received on this order, so it cannot be cancelled.');
    await prisma.purchaseOrder.update({ where: { id }, data: { status: 'CANCELLED' } });
    await audit(prisma, req, { action: 'PURCHASE_ORDER_CANCELLED', entity: 'PurchaseOrder', entityId: id });
    res.json(orderJson(await loadOrder(id), await names()));
  }));

  // ============ Goods received ============
  const grnJson = (g, n) => {
    const lines = (g.lines || []).map((l) => lineJson(l, n));
    return { ...head(g, n, { number: pad('GRN', g.id), orderId: g.orderId || null, order: g.orderId ? pad('PO', g.orderId) : '', deliveryNo: g.deliveryNo || '' }), lines, total: sumTotal(lines) };
  };
  const loadGrn = (id) => prisma.grn.findUnique({ where: { id }, include: { lines: true } });

  app.get('/api/purchase/grns', needsAny('grn.view', 'supplier_invoices.view', 'purchase_returns.view'), route(async (req, res) => {
    const where = {};
    if (Number(req.query.supplierId)) where.supplierId = Number(req.query.supplierId);
    const [rows, n] = await Promise.all([prisma.grn.findMany({ where, orderBy: { id: 'desc' }, take: 200, include: { lines: true } }), names()]);
    res.json(rows.map((g) => grnJson(g, n)));
  }));

  // Receiving: stock goes in, the ingredient's average cost is updated, and the order (if any) is ticked off.
  app.post('/api/purchase/grns', needs('grn.create'), route(async (req, res) => {
    const b = req.body || {};
    let order = null;
    if (b.orderId) {
      order = await loadOrder(Number(b.orderId) || 0);
      if (!order) throw new BadRequest('Purchase order not found.');
      if (!['APPROVED', 'PARTIAL'].includes(order.status)) throw new BadRequest('Goods can only be received against an approved order that is not complete.');
    }
    const supplier = await supplierOr400(order ? order.supplierId : b.supplierId);
    const outlet = await outletOr400(order ? order.outletId : b.outletId, req.user?.outletId || (await mainOutletId()));
    const { lines } = await readLines(b.lines, { cost: true, keepBatches: true });
    if (order) {
      const left = new Map();
      for (const l of order.lines) left.set(l.ingredientId, round((left.get(l.ingredientId) || 0) + num(l.qty) - num(l.receivedQty)));
      const taking = new Map();
      for (const l of lines) {
        if (!left.has(l.ingredientId)) throw new BadRequest('An ingredient on this delivery is not on the order.');
        taking.set(l.ingredientId, round((taking.get(l.ingredientId) || 0) + l.qty));
      }
      for (const [id, q] of taking) if (q > left.get(id) + 1e-9) throw new BadRequest(`More received than ordered (${left.get(id)} still to come).`);
    }
    const created = await prisma.$transaction(async (tx) => {
      const g = await tx.grn.create({ data: { supplierId: supplier.id, outletId: outlet.id, orderId: order?.id ?? null, deliveryNo: text(b.deliveryNo, 60) || null, note: text(b.note, 300) || null, username: req.user?.username ?? null } });
      const ids = [...new Set(lines.map((l) => l.ingredientId))];
      const stock = await onHand(tx, { ingredientIds: ids });
      const state = new Map();
      for (const i of await tx.ingredient.findMany({ where: { id: { in: ids } } })) {
        let total = 0;
        for (const [k, q] of stock) if (k.endsWith(`:${i.id}`)) total += q;
        state.set(i.id, { qty: Math.max(0, total), cost: num(i.costPerUnit) });
      }
      for (const l of lines) {
        await tx.grnLine.create({ data: { grnId: g.id, ingredientId: l.ingredientId, qty: l.qty, unitCost: l.unitCost, batchNo: l.batchNo, expiryDate: l.expiryDate } });
        await tx.stockMovement.create({ data: { outletId: outlet.id, ingredientId: l.ingredientId, qty: l.qty, type: 'PURCHASE', unitCost: l.unitCost, refType: 'GRN', refId: g.id, batchNo: l.batchNo, expiryDate: l.expiryDate, ...who(req) } });
        const s = state.get(l.ingredientId);
        s.cost = round((s.qty * s.cost + l.qty * l.unitCost) / (s.qty + l.qty), 5);
        s.qty = round(s.qty + l.qty);
      }
      for (const [id, s] of state) await tx.ingredient.update({ where: { id }, data: { costPerUnit: s.cost } });
      if (order) {
        let left = 0;
        // what arrived for an ingredient is spread across that ingredient's order lines, in order
        const byIngredient = new Map();
        for (const l of lines) byIngredient.set(l.ingredientId, round((byIngredient.get(l.ingredientId) || 0) + l.qty));
        for (const ol of order.lines) {
          const avail = byIngredient.get(ol.ingredientId) || 0;
          const open = round(num(ol.qty) - num(ol.receivedQty));
          const take = Math.min(avail, open);
          byIngredient.set(ol.ingredientId, round(avail - take));
          const received = round(num(ol.receivedQty) + take);
          if (take > 0) await tx.purchaseOrderLine.update({ where: { id: ol.id }, data: { receivedQty: received } });
          if (received < num(ol.qty) - 1e-9) left += 1;
        }
        await tx.purchaseOrder.update({ where: { id: order.id }, data: { status: left === 0 ? 'RECEIVED' : 'PARTIAL' } });
      }
      return tx.grn.findUnique({ where: { id: g.id }, include: { lines: true } });
    });
    await audit(prisma, req, { action: 'GRN_CREATED', entity: 'Grn', entityId: created.id, details: { supplier: supplier.code, outlet: outlet.code, lines: lines.length, order: order?.id ?? null } });
    res.status(201).json(grnJson(created, await names()));
  }));

  // ============ Supplier invoices ============
  const invoiceJson = (v, n) => {
    const amount = num(v.amount); const paid = num(v.paidAmount);
    const balance = round(amount - paid);
    return {
      id: v.id, number: pad('SI', v.id), invoiceNo: v.invoiceNo, supplierId: v.supplierId, supplier: n.suppliers.get(v.supplierId)?.name || '', grnId: v.grnId || null, grn: v.grnId ? pad('GRN', v.grnId) : '',
      invoiceDate: v.invoiceDate, dueDate: v.dueDate, amount, paidAmount: paid, balance, status: v.status, note: v.note || '', username: v.username || '', createdAt: v.createdAt,
      overdue: balance > 0 && new Date(v.dueDate) < new Date(new Date().toDateString()),
      payments: (v.payments || []).map((p) => ({ id: p.id, amount: num(p.amount), method: p.method, note: p.note || '', username: p.username || '', createdAt: p.createdAt })),
    };
  };
  const loadInvoice = (id) => prisma.supplierInvoice.findUnique({ where: { id }, include: { payments: true } });

  app.get('/api/purchase/invoices', needs('supplier_invoices.view'), route(async (req, res) => {
    const where = {};
    if (req.query.status) where.status = String(req.query.status).toUpperCase();
    if (Number(req.query.supplierId)) where.supplierId = Number(req.query.supplierId);
    const [rows, n] = await Promise.all([prisma.supplierInvoice.findMany({ where, orderBy: { id: 'desc' }, take: 300, include: { payments: true } }), names()]);
    const list = rows.map((v) => invoiceJson(v, n));
    res.json({ invoices: list, totals: { outstanding: round(list.reduce((s, v) => s + v.balance, 0)), overdue: round(list.filter((v) => v.overdue).reduce((s, v) => s + v.balance, 0)), count: list.length } });
  }));

  app.post('/api/purchase/invoices', needs('supplier_invoices.create'), route(async (req, res) => {
    const b = req.body || {};
    const supplier = await supplierOr400(b.supplierId);
    const invoiceNo = text(b.invoiceNo, 60);
    if (!invoiceNo) throw new BadRequest("Enter the supplier's invoice number.");
    const amount = round(Number(b.amount));
    if (!(amount > 0)) throw new BadRequest('The invoice amount must be more than 0.');
    const invoiceDate = dateOr(b.invoiceDate || new Date(), 'The invoice date', true);
    const dueDate = dateOr(b.dueDate, 'The due date') || new Date(invoiceDate.getTime() + num(supplier.paymentTermsDays) * DAY);
    let grn = null;
    if (b.grnId) {
      grn = await loadGrn(Number(b.grnId) || 0);
      if (!grn) throw new BadRequest('Goods received note not found.');
      if (grn.supplierId !== supplier.id) throw new BadRequest('That goods received note belongs to another supplier.');
    }
    if (await prisma.supplierInvoice.findFirst({ where: { supplierId: supplier.id, invoiceNo } })) throw new BadRequest(`Invoice ${invoiceNo} is already recorded for ${supplier.name}.`);
    const v = await prisma.supplierInvoice.create({ data: { supplierId: supplier.id, grnId: grn?.id ?? null, invoiceNo, invoiceDate, dueDate, amount, note: text(b.note, 300) || null, username: req.user?.username ?? null } });
    await audit(prisma, req, { action: 'SUPPLIER_INVOICE_CREATED', entity: 'SupplierInvoice', entityId: v.id, details: { supplier: supplier.code, invoiceNo, amount } });
    res.status(201).json(invoiceJson({ ...v, payments: [] }, await names()));
  }));

  app.post('/api/purchase/invoices/:id/pay', needs('supplier_invoices.pay'), route(async (req, res) => {
    const id = Number(req.params.id) || 0;
    const amount = round(Number(req.body?.amount));
    const method = ['cash', 'card', 'bank'].includes(req.body?.method) ? req.body.method : 'cash';
    if (!(amount > 0)) throw new BadRequest('The payment must be more than 0.');
    await prisma.$transaction(async (tx) => {
      const v = await tx.supplierInvoice.findUnique({ where: { id } });
      if (!v) throw new BadRequest('Supplier invoice not found.');
      const balance = round(num(v.amount) - num(v.paidAmount));
      if (balance <= 0) throw new BadRequest('This invoice is already paid.');
      if (amount > balance + 1e-9) throw new BadRequest(`Only ${balance} is left to pay on this invoice.`);
      const paid = round(num(v.paidAmount) + amount);
      await tx.supplierPayment.create({ data: { invoiceId: id, amount, method, note: text(req.body?.note, 200) || null, username: req.user?.username ?? null } });
      await tx.supplierInvoice.update({ where: { id }, data: { paidAmount: paid, status: paid >= num(v.amount) - 1e-9 ? 'PAID' : 'PARTIAL' } });
    });
    await audit(prisma, req, { action: 'SUPPLIER_INVOICE_PAID', entity: 'SupplierInvoice', entityId: id, details: { amount, method } });
    res.json(invoiceJson(await loadInvoice(id), await names()));
  }));

  // ============ Purchase returns ============
  const returnJson = (r, n) => {
    const lines = (r.lines || []).map((l) => lineJson(l, n));
    return { ...head(r, n, { number: pad('RET', r.id), reason: r.reason, grnId: r.grnId || null, grn: r.grnId ? pad('GRN', r.grnId) : '' }), lines, total: sumTotal(lines) };
  };

  app.get('/api/purchase/returns', needs('purchase_returns.view'), route(async (req, res) => {
    const [rows, n] = await Promise.all([prisma.purchaseReturn.findMany({ orderBy: { id: 'desc' }, take: 200, include: { lines: true } }), names()]);
    res.json(rows.map((r) => returnJson(r, n)));
  }));

  app.post('/api/purchase/returns', needs('purchase_returns.create'), route(async (req, res) => {
    const b = req.body || {};
    const reason = text(b.reason, 120);
    if (!reason) throw new BadRequest('Say why the goods are going back.');
    let grn = null;
    if (b.grnId) {
      grn = await loadGrn(Number(b.grnId) || 0);
      if (!grn) throw new BadRequest('Goods received note not found.');
    }
    const supplier = await supplierOr400(grn ? grn.supplierId : b.supplierId);
    const outlet = await outletOr400(grn ? grn.outletId : b.outletId, req.user?.outletId || (await mainOutletId()));
    const { lines, ingredients } = await readLines(b.lines, { cost: 'optional' });
    // credit at the price paid on that delivery, otherwise at the ingredient's average cost
    for (const l of lines) if (l.unitCost == null) l.unitCost = num(grn?.lines.find((x) => x.ingredientId === l.ingredientId)?.unitCost ?? ingredients.get(l.ingredientId).costPerUnit);
    if (grn) {
      const back = await prisma.purchaseReturn.findMany({ where: { grnId: grn.id }, include: { lines: true } });
      for (const l of lines) {
        const got = grn.lines.filter((x) => x.ingredientId === l.ingredientId).reduce((s, x) => s + num(x.qty), 0);
        const gone = back.flatMap((r) => r.lines).filter((x) => x.ingredientId === l.ingredientId).reduce((s, x) => s + num(x.qty), 0);
        if (got === 0) throw new BadRequest(`${ingredients.get(l.ingredientId).name} was not on that delivery.`);
        if (l.qty > round(got - gone) + 1e-9) throw new BadRequest(`${ingredients.get(l.ingredientId).name}: only ${round(got - gone)} can still go back from that delivery.`);
      }
    }
    const created = await prisma.$transaction(async (tx) => {
      const stock = await onHand(tx, { outletId: outlet.id, ingredientIds: lines.map((l) => l.ingredientId) });
      for (const l of lines) {
        const have = stockOf(stock, outlet.id, l.ingredientId);
        if (have < l.qty) throw new BadRequest(`${ingredients.get(l.ingredientId).name}: only ${have} in stock at ${outlet.name}.`);
      }
      const r = await tx.purchaseReturn.create({ data: { supplierId: supplier.id, outletId: outlet.id, grnId: grn?.id ?? null, reason, note: text(b.note, 300) || null, username: req.user?.username ?? null } });
      for (const l of lines) {
        await tx.purchaseReturnLine.create({ data: { returnId: r.id, ingredientId: l.ingredientId, qty: l.qty, unitCost: l.unitCost } });
        await tx.stockMovement.create({ data: { outletId: outlet.id, ingredientId: l.ingredientId, qty: -l.qty, type: 'PURCHASE_RETURN', unitCost: l.unitCost, reason: 'OTHER', note: reason, refType: 'RETURN', refId: r.id, ...who(req) } });
      }
      return tx.purchaseReturn.findUnique({ where: { id: r.id }, include: { lines: true } });
    });
    await audit(prisma, req, { action: 'PURCHASE_RETURN_CREATED', entity: 'PurchaseReturn', entityId: created.id, details: { supplier: supplier.code, lines: lines.length } });
    res.status(201).json(returnJson(created, await names()));
  }));
}
