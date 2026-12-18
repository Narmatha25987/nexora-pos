import { BadRequest } from './errors.js';
import { audit } from './permissions.js';

const text = (value, max) => String(value ?? '').trim().slice(0, max);
const optional = (value, max) => text(value, max) || null;
const round = (n, d = 3) => Math.round(n * 10 ** d) / 10 ** d;
const KINDS = ['WEIGHT', 'VOLUME', 'COUNT', 'OTHER'];

const dupe = (what) => (error) => {
  if (error.code === 'P2002') throw new BadRequest(`Another ${what} already uses this code or name.`);
  if (error.code === 'P2025') throw new BadRequest(`${what[0].toUpperCase()}${what.slice(1)} not found.`);
  throw error;
};
const idOf = (req) => Number(req.params.id) || 0;

export const outletJson = (o) => ({
  id: o.id, code: o.code, name: o.name, address: o.address || '', phone: o.phone || '', isMain: o.isMain, isActive: o.isActive,
  orders: o._count?.orders ?? 0, users: o._count?.users ?? 0,
});
export const unitJson = (u) => ({ id: u.id, code: u.code, name: u.name, kind: u.kind, factor: Number(u.factor), isBase: u.isBase, isActive: u.isActive });
export const supplierJson = (s) => ({
  id: s.id, code: s.code, name: s.name, contactPerson: s.contactPerson || '', phone: s.phone || '', email: s.email || '',
  address: s.address || '', vatNumber: s.vatNumber || '', paymentTermsDays: s.paymentTermsDays, notes: s.notes || '', isActive: s.isActive,
});
export const groupJson = (g) => ({
  id: g.id, name: g.name, required: g.required, multiple: g.multiple, maxSelect: g.maxSelect, sortOrder: g.sortOrder, isActive: g.isActive,
  options: (g.options || []).map((o) => ({ id: o.id, name: o.name, price: Number(o.price), isActive: o.isActive })),
  productIds: (g.products || []).map((p) => p.productId),
});

export function outletData(body = {}) {
  const data = { code: text(body.code, 20).toUpperCase(), name: text(body.name, 80), address: optional(body.address, 200), phone: optional(body.phone, 30) };
  if (!data.code || !data.name) throw new BadRequest('Enter an outlet code and name.');
  if (!/^[A-Z0-9_-]+$/.test(data.code)) throw new BadRequest('Outlet code: letters, numbers, dash or underscore only.');
  return data;
}

export function unitData(body = {}) {
  const data = { code: text(body.code, 12), name: text(body.name, 40), kind: String(body.kind || 'COUNT').toUpperCase(), factor: Number(body.factor ?? 1), isBase: Boolean(body.isBase) };
  if (!data.code || !data.name) throw new BadRequest('Enter a unit code and name.');
  if (!KINDS.includes(data.kind)) throw new BadRequest('Choose what the unit measures.');
  if (!(data.factor > 0)) throw new BadRequest('Conversion factor must be more than 0.');
  if (data.isBase) data.factor = 1;
  return data;
}

export function supplierData(body = {}) {
  const data = {
    code: text(body.code, 20).toUpperCase(), name: text(body.name, 100), contactPerson: optional(body.contactPerson, 80), phone: optional(body.phone, 30),
    email: optional(body.email, 100), address: optional(body.address, 200), vatNumber: optional(body.vatNumber, 40), notes: optional(body.notes, 300),
    paymentTermsDays: Number(body.paymentTermsDays ?? 0),
  };
  if (!data.code || !data.name) throw new BadRequest('Enter a supplier code and name.');
  if (!Number.isInteger(data.paymentTermsDays) || data.paymentTermsDays < 0 || data.paymentTermsDays > 365) throw new BadRequest('Payment terms must be 0 to 365 days.');
  if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) throw new BadRequest('Enter a valid email address.');
  return data;
}

export function groupData(body = {}) {
  const data = { name: text(body.name, 60), required: Boolean(body.required), multiple: body.multiple !== false, maxSelect: Number(body.maxSelect ?? 0) };
  if (!data.name) throw new BadRequest('Enter a group name.');
  if (!Number.isInteger(data.maxSelect) || data.maxSelect < 0 || data.maxSelect > 50) throw new BadRequest('Maximum choices must be 0 (no limit) to 50.');
  if (!data.multiple) data.maxSelect = 1;
  const options = (Array.isArray(body.options) ? body.options : []).map((o) => ({
    id: Number(o.id) || null, name: text(o.name, 60), price: Number(o.price ?? 0), isActive: o.isActive !== false,
  }));
  if (options.length === 0) throw new BadRequest('Add at least one option.');
  for (const o of options) {
    if (!o.name) throw new BadRequest('Every option needs a name.');
    if (!(o.price >= 0) || o.price > 9999) throw new BadRequest(`${o.name}: price must be 0 or more.`);
    o.price = round(o.price);
  }
  if (new Set(options.map((o) => o.name.toLowerCase())).size !== options.length) throw new BadRequest('Two options have the same name.');
  const productIds = [...new Set((Array.isArray(body.productIds) ? body.productIds : []).map(Number).filter((n) => Number.isInteger(n) && n > 0))];
  return { data, options, productIds };
}

// Subcategories: two levels only. Returns the parentId to store (null for a top-level category).
export async function checkParent(prisma, id, body) {
  const wanted = body.parentId === '' || body.parentId === null ? null : Number(body.parentId);
  if (wanted === null) return null;
  if (!Number.isInteger(wanted) || wanted <= 0) throw new BadRequest('Choose a valid parent category.');
  if (id && wanted === id) throw new BadRequest('A category cannot be its own parent.');
  const parent = await prisma.category.findUnique({ where: { id: wanted } });
  if (!parent) throw new BadRequest('The parent category no longer exists.');
  if (parent.parentId) throw new BadRequest('Only two levels are allowed: pick a main category as the parent.');
  if (id && (await prisma.category.count({ where: { parentId: id } })) > 0) throw new BadRequest('This category has subcategories, so it cannot go under another category.');
  return wanted;
}

export function phase2Routes(app, prisma, route) {
  // ---- Outlets ----
  app.get('/api/outlets', route(async (req, res) => {
    const rows = await prisma.outlet.findMany({ orderBy: [{ isMain: 'desc' }, { name: 'asc' }], include: { _count: { select: { orders: true, users: true } } } });
    res.json(rows.map(outletJson));
  }));

  app.post('/api/outlets', route(async (req, res) => {
    const data = { ...outletData(req.body), isActive: true, isMain: false };
    const row = await prisma.outlet.create({ data }).catch(dupe('outlet'));
    await audit(prisma, req, { action: 'OUTLET_CREATED', entity: 'Outlet', entityId: row.id, details: { code: row.code } });
    res.status(201).json(outletJson(row));
  }));

  app.put('/api/outlets/:id', route(async (req, res) => {
    const id = idOf(req);
    const before = await prisma.outlet.findUnique({ where: { id } });
    if (!before) throw new BadRequest('Outlet not found.');
    const data = { ...outletData(req.body), isActive: req.body?.isActive !== false };
    const makeMain = Boolean(req.body?.isMain);
    if (before.isMain && !makeMain) throw new BadRequest('There must always be a main outlet. Make another outlet the main one instead.');
    if (before.isMain && !data.isActive) throw new BadRequest('The main outlet cannot be switched off.');
    if (makeMain && !data.isActive) throw new BadRequest('The main outlet must be active.');
    const row = await prisma.$transaction(async (tx) => {
      if (makeMain && !before.isMain) await tx.outlet.updateMany({ where: { isMain: true }, data: { isMain: false } });
      return tx.outlet.update({ where: { id }, data: { ...data, isMain: makeMain || before.isMain } });
    }).catch(dupe('outlet'));
    await audit(prisma, req, { action: 'OUTLET_UPDATED', entity: 'Outlet', entityId: id, details: { code: row.code, isActive: row.isActive, isMain: row.isMain } });
    res.json(outletJson(row));
  }));

  // ---- Units of measurement ----
  app.get('/api/units', route(async (req, res) => {
    res.json((await prisma.unit.findMany({ orderBy: [{ kind: 'asc' }, { factor: 'asc' }, { code: 'asc' }] })).map(unitJson));
  }));

  // A kind has one base unit (factor 1); making another unit the base moves the base and rescales the others.
  async function saveUnit(id, body) {
    const data = unitData(body);
    return prisma.$transaction(async (tx) => {
      const before = id ? await tx.unit.findUnique({ where: { id } }) : null;
      if (id && !before) throw new BadRequest('Unit not found.');
      const isActive = body.isActive !== false;
      if (before?.isBase && !data.isBase && data.kind === before.kind) throw new BadRequest('Every kind needs a base unit. Make another unit the base instead.');
      if (data.kind === 'OTHER') data.isBase = false;
      if (data.isBase) {
        const oldBase = await tx.unit.findFirst({ where: { kind: data.kind, isBase: true, NOT: id ? { id } : undefined } });
        if (oldBase) {
          // The new base is worth `factor` old-base units: divide the others of this kind by that to keep every conversion true.
          const was = before && before.kind === data.kind ? Number(before.factor) : 1;
          const others = await tx.unit.findMany({ where: { kind: data.kind, NOT: [{ id: oldBase.id }, ...(id ? [{ id }] : [])] } });
          for (const u of others) await tx.unit.update({ where: { id: u.id }, data: { factor: round(Number(u.factor) / was, 6) } });
          await tx.unit.update({ where: { id: oldBase.id }, data: { isBase: false, factor: round(1 / was, 6) } });
        }
      } else if (data.kind !== 'OTHER' && !(await tx.unit.findFirst({ where: { kind: data.kind, isBase: true, NOT: id ? { id } : undefined } }))) {
        throw new BadRequest('Add a base unit with factor 1 for this kind first (for example gram for weight).');
      }
      return id ? tx.unit.update({ where: { id }, data: { ...data, isActive } }) : tx.unit.create({ data: { ...data, isActive } });
    });
  }

  app.post('/api/units', route(async (req, res) => {
    res.status(201).json(unitJson(await saveUnit(0, req.body).catch(dupe('unit'))));
  }));
  app.put('/api/units/:id', route(async (req, res) => {
    res.json(unitJson(await saveUnit(idOf(req), req.body).catch(dupe('unit'))));
  }));

  // ---- Suppliers ----
  app.get('/api/suppliers', route(async (req, res) => {
    res.json((await prisma.supplier.findMany({ orderBy: { name: 'asc' } })).map(supplierJson));
  }));
  app.post('/api/suppliers', route(async (req, res) => {
    const row = await prisma.supplier.create({ data: { ...supplierData(req.body), isActive: true } }).catch(dupe('supplier'));
    await audit(prisma, req, { action: 'SUPPLIER_CREATED', entity: 'Supplier', entityId: row.id, details: { code: row.code, name: row.name } });
    res.status(201).json(supplierJson(row));
  }));
  app.put('/api/suppliers/:id', route(async (req, res) => {
    const row = await prisma.supplier.update({ where: { id: idOf(req) }, data: { ...supplierData(req.body), isActive: req.body?.isActive !== false } }).catch(dupe('supplier'));
    await audit(prisma, req, { action: 'SUPPLIER_UPDATED', entity: 'Supplier', entityId: row.id, details: { code: row.code, isActive: row.isActive } });
    res.json(supplierJson(row));
  }));

  // ---- Modifier groups (extras and add-ons) ----
  const withOptions = { options: { orderBy: { sortOrder: 'asc' } }, products: { select: { productId: true } } };

  app.get('/api/modifier-groups', route(async (req, res) => {
    res.json((await prisma.modifierGroup.findMany({ orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }], include: withOptions })).map(groupJson));
  }));

  async function saveGroup(id, body) {
    const { data, options, productIds } = groupData(body);
    const found = productIds.length ? await prisma.product.count({ where: { id: { in: productIds } } }) : 0;
    if (found !== productIds.length) throw new BadRequest('A chosen product no longer exists.');
    const isActive = body.isActive !== false;
    return prisma.$transaction(async (tx) => {
      let group;
      if (id) {
        if (!(await tx.modifierGroup.findUnique({ where: { id } }))) throw new BadRequest('Group not found.');
        group = await tx.modifierGroup.update({ where: { id }, data: { ...data, isActive } });
        const keep = options.map((o) => o.id).filter(Boolean);
        await tx.modifierOption.deleteMany({ where: { groupId: id, id: { notIn: keep } } });
        await tx.productModifierGroup.deleteMany({ where: { groupId: id } });
      } else {
        const last = await tx.modifierGroup.aggregate({ _max: { sortOrder: true } });
        group = await tx.modifierGroup.create({ data: { ...data, isActive, sortOrder: (last._max.sortOrder ?? 0) + 1 } });
      }
      for (const [sortOrder, o] of options.entries()) {
        const fields = { name: o.name, price: o.price, isActive: o.isActive, sortOrder };
        if (o.id && id && (await tx.modifierOption.count({ where: { id: o.id, groupId: id } }))) await tx.modifierOption.update({ where: { id: o.id }, data: fields });
        else await tx.modifierOption.create({ data: { ...fields, groupId: group.id } });
      }
      if (productIds.length) await tx.productModifierGroup.createMany({ data: productIds.map((productId) => ({ productId, groupId: group.id })) });
      return tx.modifierGroup.findUnique({ where: { id: group.id }, include: withOptions });
    });
  }

  app.post('/api/modifier-groups', route(async (req, res) => {
    res.status(201).json(groupJson(await saveGroup(0, req.body).catch(dupe('modifier group'))));
  }));
  app.put('/api/modifier-groups/:id', route(async (req, res) => {
    res.json(groupJson(await saveGroup(idOf(req), req.body).catch(dupe('modifier group'))));
  }));
  app.delete('/api/modifier-groups/:id', route(async (req, res) => {
    await prisma.modifierGroup.delete({ where: { id: idOf(req) } }).catch(dupe('modifier group'));
    res.json({ ok: true });
  }));
}
