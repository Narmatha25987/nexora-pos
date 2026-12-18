import { recipeRowError } from '../../shared/costing.js';
import { BadRequest } from './errors.js';

const ingredientJson = (i) => ({
  id: i.id, sku: i.sku, name: i.name, unit: i.unit, costPerUnit: Number(i.costPerUnit), barcode: i.barcode || '',
  category: i.category || '', purchaseUnit: i.purchaseUnit || '', factor: Number(i.factor), supplier: i.supplier || '',
  reorderLevel: Number(i.reorderLevel ?? 0), isActive: i.isActive,
});

function ingredientData(body = {}) {
  const text = (key, max = 80) => String(body[key] ?? '').trim().slice(0, max);
  const data = {
    sku: text('sku', 40), name: text('name'), unit: text('unit', 10),
    barcode: text('barcode', 60) || null, category: text('category') || null,
    purchaseUnit: text('purchaseUnit', 10) || null, supplier: text('supplier') || null,
    factor: Number(body.factor), costPerUnit: Number(body.costPerUnit), reorderLevel: Number(body.reorderLevel ?? 0) || 0, isActive: body.isActive !== false,
  };
  if (!data.sku || !data.name || !data.unit) throw new BadRequest('Code, name and ingredient unit are required.');
  if (!(data.factor > 0)) throw new BadRequest('Conversion factor must be more than 0.');
  if (!(data.costPerUnit >= 0)) throw new BadRequest('Cost must be 0 or more.');
  if (data.reorderLevel < 0) throw new BadRequest('Reorder level must be 0 or more.');
  return data;
}

const duplicate = (error) => {
  if (error.code === 'P2002') throw new BadRequest('Another ingredient already uses this code.');
  throw error;
};

export function mastersRoutes(app, prisma, route) {
  app.get('/api/ingredients', route(async (req, res) => {
    res.json((await prisma.ingredient.findMany({ orderBy: { name: 'asc' } })).map(ingredientJson));
  }));

  app.post('/api/ingredients', route(async (req, res) => {
    const row = await prisma.ingredient.create({ data: ingredientData(req.body) }).catch(duplicate);
    res.status(201).json(ingredientJson(row));
  }));

  app.put('/api/ingredients/:id', route(async (req, res) => {
    const row = await prisma.ingredient.update({ where: { id: Number(req.params.id) || 0 }, data: ingredientData(req.body) }).catch(duplicate);
    res.json(ingredientJson(row));
  }));

  app.get('/api/recipes', route(async (req, res) => {
    const products = await prisma.product.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
      include: { category: true, recipe: { orderBy: { sortOrder: 'asc' } } },
    });
    res.json(products.map((p) => ({
      id: p.id, sku: p.sku, name: p.name, category: p.category.name, price: Number(p.price),
      items: p.recipe.map((r) => ({
        ingredientId: r.ingredientId, standardQty: Number(r.standardQty), minQty: Number(r.minQty), maxQty: Number(r.maxQty),
        stepQty: Number(r.stepQty), stepPrice: Number(r.stepPrice), yieldPercent: Number(r.yieldPercent),
      })),
    })));
  }));

  // Saves the whole recipe. Old orders keep their own copy, so they do not change.
  app.put('/api/recipes/:productId', route(async (req, res) => {
    const productId = Number(req.params.productId) || 0;
    const items = req.body?.items;
    if (!Array.isArray(items)) throw new BadRequest('No recipe lines sent.');
    if (!(await prisma.product.findUnique({ where: { id: productId } }))) throw new BadRequest('Product not found.');
    const ids = items.map((i) => Number(i.ingredientId));
    if (new Set(ids).size !== ids.length) throw new BadRequest('An ingredient appears twice.');
    const found = await prisma.ingredient.findMany({ where: { id: { in: ids } } });
    if (found.length !== ids.length) throw new BadRequest('An ingredient in this recipe no longer exists.');
    const writes = items.map((item, sortOrder) => {
      const problem = recipeRowError(item);
      if (problem) throw new BadRequest(`${found.find((f) => f.id === ids[sortOrder]).name}: ${problem}.`);
      const data = { sortOrder };
      for (const key of ['standardQty', 'minQty', 'maxQty', 'stepQty', 'stepPrice', 'yieldPercent']) data[key] = Number(item[key]);
      return { ingredientId: ids[sortOrder], data };
    });
    await prisma.$transaction([
      prisma.recipeItem.deleteMany({ where: { productId, ingredientId: { notIn: ids } } }),
      ...writes.map(({ ingredientId, data }) => prisma.recipeItem.upsert({
        where: { productId_ingredientId: { productId, ingredientId } },
        update: data,
        create: { productId, ingredientId, ...data },
      })),
    ]);
    res.json({ ok: true });
  }));
}
