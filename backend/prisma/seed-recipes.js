// Sample recipes for every product that has none. Never changes a recipe or ingredient you already have.
// Quantities, costs and extra prices are made up - correct them on the Recipes and Ingredients screens.
import { pathToFileURL } from 'node:url';

// code: [name, unit, cost per unit]
export const INGREDIENTS = {
  FLOUR: ['Flour', 'g', 0.00035], BUTTER: ['Butter', 'g', 0.003], YEAST: ['Yeast', 'g', 0.003], SALT: ['Salt', 'g', 0.0002],
  CHEESE: ['Cheese', 'g', 0.0035], ALMOND: ['Almonds', 'g', 0.005], CHOC: ['Chocolate Chips', 'g', 0.0075],
  COFFEE: ['Coffee Beans', 'g', 0.007], MILK: ['Milk', 'ml', 0.00065], SUGAR: ['Sugar', 'g', 0.00044],
  OLIVE: ['Olives', 'g', 0.0025], SEEDS: ['Mixed Seeds', 'g', 0.0035], CREAMCH: ['Cream Cheese', 'g', 0.004],
  RASP: ['Raspberry', 'g', 0.005], TOMATO: ['Tomato', 'g', 0.0005], CINNAMON: ['Cinnamon', 'g', 0.004], ICING: ['Sugar Icing', 'g', 0.0017],
  BREAD: ['Bread Slices', 'pcs', 0.035], VEG: ['Mixed Vegetables', 'g', 0.001], CHICKEN: ['Chicken', 'g', 0.002], MAYO: ['Mayonnaise', 'g', 0.0018],
  SPONGE: ['Sponge Base', 'g', 0.004], CREAM: ['Fresh Cream', 'g', 0.0025], JAM: ['Berry Jam', 'g', 0.0025], CHOCSAUCE: ['Chocolate Sauce', 'ml', 0.003],
  CHOCPOWDER: ['Cocoa Powder', 'g', 0.008], ICE: ['Ice Cubes', 'g', 0.0003], TEA: ['Tea Leaves', 'g', 0.004], GINGER: ['Ginger', 'g', 0.001],
  GREENTEA: ['Green Tea Bag', 'pcs', 0.04], HONEY: ['Honey', 'ml', 0.0035], LEMON: ['Lemon Juice', 'ml', 0.0015], PEACH: ['Peach Syrup', 'ml', 0.0025],
  MINT: ['Mint Leaves', 'g', 0.002], SODA: ['Soda', 'ml', 0.0004], BERRY: ['Berry Syrup', 'ml', 0.0025], ORANGE: ['Oranges', 'g', 0.0007],
};

// Each row: [code, standard, min, max, step, price per extra step in OMR]
const fixed = (code, q) => [code, q, q, q, q, 0];
const removable = (code, q, price = 0) => [code, q, 0, q * 3, q, price]; // can be removed, or doubled / tripled
const atLeast = (code, q, max, step, price) => [code, q, q, max, step, price];
const addOn = (code, step, max, price) => [code, 0, 0, max, step, price];

const bread = (...extra) => [fixed('FLOUR', 250), fixed('YEAST', 5), removable('SALT', 5), ...extra];
const pastry = (...extra) => [fixed('FLOUR', 100), atLeast('BUTTER', 30, 70, 10, 0.15), fixed('YEAST', 5), ...extra];
const sandwich = (...extra) => [fixed('BREAD', 2), removable('BUTTER', 10, 0.1), removable('TOMATO', 30), addOn('CHEESE', 20, 60, 0.3), removable('MAYO', 15, 0.1), ...extra];
const cake = (...extra) => [fixed('SPONGE', 90), ...extra];
const shot = atLeast('COFFEE', 18, 36, 18, 0.4);
const sugar = addOn('SUGAR', 5, 15, 0);
const iced = (...extra) => [...extra, removable('ICE', 100), sugar];
const mojito = (...extra) => [fixed('SODA', 200), removable('LEMON', 20), removable('MINT', 5), removable('ICE', 100), sugar, ...extra];

export const RECIPES = {
  'Classic Sourdough': bread(addOn('SEEDS', 10, 30, 0.2), addOn('OLIVE', 20, 60, 0.3)),
  'Multigrain Sourdough': bread(removable('SEEDS', 20, 0.2), addOn('OLIVE', 20, 60, 0.3)),
  'Olive Sourdough': bread(removable('OLIVE', 30, 0.3), addOn('CHEESE', 25, 50, 0.3)),
  'French Croissant': pastry(removable('SALT', 2), addOn('CHEESE', 25, 50, 0.3), addOn('CHOC', 10, 30, 0.2)),
  'Raspberry Cream Cheese Danish': pastry(removable('CREAMCH', 30, 0.3), removable('RASP', 20, 0.35), addOn('ALMOND', 10, 30, 0.25)),
  'Mediterranean Danish': pastry(removable('CHEESE', 25, 0.3), removable('OLIVE', 20, 0.3), removable('TOMATO', 30, 0.1)),
  'Almond Pain au Chocolat': pastry(removable('CHOC', 20, 0.35), removable('ALMOND', 10, 0.25)),
  'Cinnamon Rolls': pastry(removable('CINNAMON', 3, 0.05), removable('ICING', 15, 0.1), addOn('ALMOND', 10, 30, 0.25)),
  'Croissant Loaf': pastry(addOn('CHOC', 20, 60, 0.35), addOn('ALMOND', 20, 40, 0.45)),
  'Grilled Veg Sandwich': sandwich(fixed('VEG', 80), addOn('OLIVE', 15, 45, 0.25)),
  'Chicken Club Sandwich': sandwich(atLeast('CHICKEN', 80, 160, 40, 0.5)),
  'Victorian Cake Slice': cake(removable('CREAM', 30, 0.3), removable('JAM', 15, 0.15)),
  'Chocolate Cake Slice': cake(removable('CHOCSAUCE', 20, 0.25), addOn('CREAM', 30, 60, 0.3), addOn('CHOC', 10, 30, 0.2)),
  'Milk Bread': bread(fixed('MILK', 100), removable('BUTTER', 15, 0.1), removable('SUGAR', 10)),
  'Burger Buns': bread(removable('BUTTER', 15, 0.1), removable('SEEDS', 5, 0.1)),
  Espresso: [shot, sugar],
  Americano: [shot, sugar, addOn('MILK', 30, 90, 0.1)],
  Cappuccino: [shot, removable('MILK', 150, 0.1), sugar],
  Latte: [shot, removable('MILK', 150, 0.1), sugar],
  'Iced Americano': iced(shot),
  'Iced Latte': iced(shot, atLeast('MILK', 150, 250, 50, 0.1)),
  'Hot Chocolate': [fixed('MILK', 180), atLeast('CHOCPOWDER', 20, 40, 10, 0.2), sugar, addOn('CREAM', 20, 40, 0.25)],
  Babyccino: [fixed('MILK', 90), removable('CHOCPOWDER', 2, 0.05)],
  'Masala Tea': [fixed('TEA', 5), removable('MILK', 100, 0.1), removable('SUGAR', 8), removable('GINGER', 3, 0.05)],
  'Green Tea': [fixed('GREENTEA', 1), addOn('HONEY', 10, 20, 0.15), addOn('LEMON', 10, 20, 0.1)],
  'Lemon Iced Tea': iced(fixed('TEA', 5), atLeast('LEMON', 20, 40, 10, 0.1)),
  'Peach Iced Tea': iced(fixed('TEA', 5), atLeast('PEACH', 25, 50, 25, 0.2)),
  'Classic Mojito': mojito(),
  'Berry Mojito': mojito(atLeast('BERRY', 25, 50, 25, 0.25)),
  'Fresh Orange Juice': [fixed('ORANGE', 300), removable('ICE', 80), sugar],
};

export async function seedRecipes(prisma) {
  const ids = {};
  for (const [code, [name, unit, costPerUnit]] of Object.entries(INGREDIENTS)) {
    const sku = `ING-${code}`;
    ids[code] = (await prisma.ingredient.upsert({ where: { sku }, update: {}, create: { sku, name, unit, costPerUnit } })).id;
  }
  const products = await prisma.product.findMany({ where: { recipe: { none: {} } } });
  let added = 0;
  for (const product of products) {
    const rows = RECIPES[product.name];
    if (!rows) continue;
    await prisma.recipeItem.createMany({
      data: rows.map(([code, standardQty, minQty, maxQty, stepQty, stepPrice], sortOrder) => (
        { productId: product.id, ingredientId: ids[code], standardQty, minQty, maxQty, stepQty, stepPrice, sortOrder }
      )),
    });
    added += 1;
  }
  return added;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const { PrismaClient } = await import('@prisma/client');
  const prisma = new PrismaClient();
  console.log(`Added sample recipes to ${await seedRecipes(prisma)} products.`);
  await prisma.$disconnect();
}
