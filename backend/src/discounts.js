import { BadRequest } from './errors.js';
import { audit, needs, needsAny } from './permissions.js';

const num = (v) => Number(v ?? 0);
const presetJson = (p) => ({ id: p.id, name: p.name, percent: num(p.percent), isActive: p.isActive });

// Named discount percentages (Staff 30%, Cafe samples 100% ...). Cashiers read the active ones; managers edit the list.
export function discountRoutes(app, prisma, route) {
  const clean = (b = {}) => {
    const name = String(b.name ?? '').trim().slice(0, 60);
    if (!name) throw new BadRequest('Enter a name for the discount.');
    const percent = Math.round(Number(b.percent) * 100) / 100;
    if (!(percent > 0 && percent <= 100)) throw new BadRequest('The percentage must be more than 0 and at most 100.');
    return { name, percent, isActive: b.isActive !== false };
  };
  const dupe = (e) => { if (e?.code === 'P2002') throw new BadRequest('A discount with this name already exists.'); throw e; };

  app.get('/api/discount-presets', needsAny('orders.discount', 'discounts.view'), route(async (req, res) => {
    const manage = req.permissions.has('discounts.view');
    const rows = await prisma.discountPreset.findMany({ orderBy: [{ percent: 'asc' }, { name: 'asc' }] });
    res.json(rows.filter((p) => manage || p.isActive).map(presetJson));
  }));

  app.post('/api/discount-presets', needs('discounts.edit'), route(async (req, res) => {
    const taken = await prisma.discountPreset.findFirst({ where: { name: clean(req.body).name } });
    if (taken) throw new BadRequest('A discount with this name already exists.');
    const row = await prisma.discountPreset.create({ data: clean(req.body) }).catch(dupe);
    await audit(prisma, req, { action: 'DISCOUNT_PRESET_CREATED', entity: 'DiscountPreset', entityId: row.id, details: { name: row.name, percent: num(row.percent) } });
    res.status(201).json(presetJson(row));
  }));

  app.put('/api/discount-presets/:id', needs('discounts.edit'), route(async (req, res) => {
    const id = Number(req.params.id) || 0;
    if (!(await prisma.discountPreset.findUnique({ where: { id } }))) throw new BadRequest('Discount not found.');
    const data = clean(req.body);
    const other = await prisma.discountPreset.findFirst({ where: { name: data.name } });
    if (other && other.id !== id) throw new BadRequest('A discount with this name already exists.');
    const row = await prisma.discountPreset.update({ where: { id }, data }).catch(dupe);
    await audit(prisma, req, { action: 'DISCOUNT_PRESET_UPDATED', entity: 'DiscountPreset', entityId: id, details: { name: row.name, percent: num(row.percent), isActive: row.isActive } });
    res.json(presetJson(row));
  }));
}
