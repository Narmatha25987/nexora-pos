// Sample menu. Selling prices in OMR, from the Oman bakery price list (suggested prices).
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const MENU = {
  Sourdough: [['Classic Sourdough', 2.5], ['Multigrain Sourdough', 2.8], ['Olive Sourdough', 3]],
  Croissants: [
    ['Butter Sourdough Croissant', 1.1], ['French Croissant', 0.9], ['Raspberry Cream Cheese Danish', 1.4],
    ['Cheese Croissant', 1.2], ['Mediterranean Danish', 1.3], ['Almond Pain au Chocolat', 1.2],
    ['Cinnamon Rolls', 1], ['Croissant Loaf', 2.2],
  ],
  Sandwiches: [['Grilled Veg Sandwich', 1.5], ['Chicken Club Sandwich', 1.8]],
  Cakes: [['Victorian Cake Slice', 1.6], ['Chocolate Cake Slice', 1.5]],
  'Soft SD Breads': [['Milk Bread', 1.5], ['Burger Buns', 0.6]],
  'Hot Coffee': [['Espresso', 0.8], ['Americano', 0.9], ['Cappuccino', 1.2], ['Latte', 1.2]],
  'Iced Coffee': [['Iced Americano', 1], ['Iced Latte', 1.3]],
  'Non Coffee Drinks': [['Hot Chocolate', 1.2], ['Babyccino', 0.5]],
  'Milk Alternatives': [['Oat Milk', 0.5], ['Almond Milk', 0.5]],
  Tea: [['Masala Tea', 0.6], ['Green Tea', 0.7]],
  'Iced Tea': [['Lemon Iced Tea', 0.9], ['Peach Iced Tea', 0.9]],
  Mojitos: [['Classic Mojito', 1.1], ['Berry Mojito', 1.2]],
  Drinks: [['Water Bottle', 0.3], ['Fresh Orange Juice', 1]],
};

await prisma.setting.upsert({
  where: { id: 1 },
  update: {},
  create: { id: 1, shopName: 'Nexora Point of Sale' },
});

let c = 0;
let n = 0;
for (const [name, products] of Object.entries(MENU)) {
  c += 1;
  const category = await prisma.category.upsert({ where: { name }, update: {}, create: { name, sortOrder: c } });
  for (const [index, [productName, price]] of products.entries()) {
    n += 1;
    const sku = `SKU-${String(n).padStart(4, '0')}`;
    // update: {} so re-running never overwrites prices you have changed
    await prisma.product.upsert({
      where: { sku },
      update: {},
      create: { sku, name: productName, price, categoryId: category.id, sortOrder: index },
    });
  }
}
// Sample barcodes (only where none is set)
for (const p of await prisma.product.findMany({ where: { barcode: null } })) {
  await prisma.product.update({ where: { id: p.id }, data: { barcode: `890100${String(p.id).padStart(6, '0')}` } });
}

// Sample recipes. Costs and extra prices (OMR) are made up - replace them.
const INGREDIENTS = {
  'ING-FLOUR': ['Flour', 'g', 0.00035], 'ING-BUTTER': ['Butter', 'g', 0.003], 'ING-YEAST': ['Yeast', 'g', 0.003],
  'ING-SALT': ['Salt', 'g', 0.0002], 'ING-CHEESE': ['Cheese', 'g', 0.0035], 'ING-ALMOND': ['Almonds', 'g', 0.005],
  'ING-CHOC': ['Chocolate Chips', 'g', 0.0075], 'ING-COFFEE': ['Coffee Beans', 'g', 0.007], 'ING-MILK': ['Milk', 'ml', 0.00065],
  'ING-SUGAR': ['Sugar', 'g', 0.00044],
};
// [ingredient, standard, min, max, step, price per extra step in OMR]
const croissant = [
  ['ING-FLOUR', 100, 100, 100, 100, 0], ['ING-BUTTER', 30, 30, 70, 10, 0.15], ['ING-YEAST', 5, 5, 5, 5, 0],
  ['ING-SALT', 2, 0, 2, 2, 0], ['ING-CHOC', 10, 0, 30, 10, 0.2], ['ING-CHEESE', 0, 0, 50, 25, 0.3],
  ['ING-ALMOND', 0, 0, 30, 10, 0.25],
];
const coffee = [
  ['ING-COFFEE', 18, 18, 36, 18, 0.4], ['ING-MILK', 150, 0, 250, 50, 0.1], ['ING-SUGAR', 0, 0, 15, 5, 0],
];
const RECIPES = { 'Butter Sourdough Croissant': croissant, 'Cheese Croissant': croissant, Cappuccino: coffee, Latte: coffee };

const ids = {};
for (const [sku, [name, unit, costPerUnit]] of Object.entries(INGREDIENTS)) {
  ids[sku] = (await prisma.ingredient.upsert({ where: { sku }, update: {}, create: { sku, name, unit, costPerUnit } })).id;
}
for (const [productName, items] of Object.entries(RECIPES)) {
  const product = await prisma.product.findFirst({ where: { name: productName } });
  if (!product) continue;
  for (const [sortOrder, [sku, standardQty, minQty, maxQty, stepQty, stepPrice]] of items.entries()) {
    const ingredientId = ids[sku];
    await prisma.recipeItem.upsert({
      where: { productId_ingredientId: { productId: product.id, ingredientId } },
      update: {},
      create: { productId: product.id, ingredientId, standardQty, minQty, maxQty, stepQty, stepPrice, sortOrder },
    });
  }
}

// First logins, only when there are no users yet. Change these passwords before real use (npm run user:add).
if ((await prisma.user.count()) === 0) {
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'Admin@123';
  const cashierPassword = process.env.SEED_CASHIER_PASSWORD || 'Cashier@123';
  await prisma.user.createMany({
    data: [
      { username: 'admin', name: 'Admin', role: 'ADMIN', passwordHash: await bcrypt.hash(adminPassword, 10) },
      { username: 'cashier', name: 'Cashier', role: 'CASHIER', passwordHash: await bcrypt.hash(cashierPassword, 10) },
    ],
  });
  console.log('Created logins: admin and cashier (see README for the first passwords).');
}

console.log(`Seeded ${c} categories and ${n} products.`);
await prisma.$disconnect();
