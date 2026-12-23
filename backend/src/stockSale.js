// Takes the ingredients of a sold order out of stock (one CONSUMPTION movement per ingredient, in the outlet that sold it).
// The quantity per portion is the recipe quantity, or the cashier's changed quantity (extra, less or none).
const num = (v) => Number(v ?? 0);

export async function consumeForOrder(tx, order, user) {
  const lines = order.lines || [];
  if (lines.length === 0) return 0;
  const outletId = order.outletId ?? (await tx.outlet.findFirst({ where: { isMain: true }, select: { id: true } }))?.id ?? null;
  if (!outletId) return 0;
  const products = await tx.product.findMany({
    where: { id: { in: [...new Set(lines.map((l) => l.productId))] } },
    include: { recipe: { include: { ingredient: true } } },
  });
  const used = new Map(); // ingredientId -> { qty, cost }
  for (const line of lines) {
    const product = products.find((p) => p.id === line.productId);
    for (const item of product?.recipe || []) {
      const changed = (Array.isArray(line.customization) ? line.customization : []).find((c) => c.recipeItemId === item.id);
      const perPortion = changed ? num(changed.finalQty) : num(item.standardQty);
      if (perPortion <= 0) continue;
      const row = used.get(item.ingredientId) || { qty: 0, cost: num(item.ingredient?.costPerUnit) };
      row.qty += perPortion * line.qty;
      used.set(item.ingredientId, row);
    }
  }
  for (const [ingredientId, row] of used) {
    await tx.stockMovement.create({ data: {
      outletId, ingredientId, qty: -Math.round(row.qty * 1000) / 1000, type: 'CONSUMPTION', unitCost: row.cost || null,
      reason: 'SALE', refType: 'ORDER', refId: order.id, note: `Bill #${1000 + order.id}`, userId: user?.id ?? null, username: user?.username ?? null,
    } });
  }
  return used.size;
}
