// Sample menu. Prices are placeholders in INR - replace them with the real price list.
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const MENU = {
  Sourdough: [['Classic Sourdough', 220], ['Multigrain Sourdough', 260], ['Olive Sourdough', 290]],
  Croissants: [
    ['Butter Sourdough Croissant', 160], ['French Croissant', 150], ['Raspberry Cream Cheese Danish', 220],
    ['Cheese Croissant', 190], ['Mediterranean Danish', 210], ['Almond Pain au Chocolat', 240],
    ['Cinnamon Rolls', 180], ['Croissant Loaf', 320],
  ],
  Sandwiches: [['Grilled Veg Sandwich', 210], ['Chicken Club Sandwich', 280]],
  Cakes: [['Victorian Cake Slice', 230], ['Chocolate Cake Slice', 240]],
  'Soft SD Breads': [['Milk Bread', 140], ['Burger Buns', 120]],
  'Hot Coffee': [['Espresso', 120], ['Americano', 140], ['Cappuccino', 180], ['Latte', 190]],
  'Iced Coffee': [['Iced Americano', 160], ['Iced Latte', 210]],
  'Non Coffee Drinks': [['Hot Chocolate', 200], ['Babyccino', 90]],
  'Milk Alternatives': [['Oat Milk', 50], ['Almond Milk', 60]],
  Tea: [['Masala Tea', 80], ['Green Tea', 90]],
  'Iced Tea': [['Lemon Iced Tea', 140], ['Peach Iced Tea', 150]],
  Mojitos: [['Classic Mojito', 170], ['Berry Mojito', 190]],
  Drinks: [['Water Bottle', 30], ['Fresh Orange Juice', 180]],
};

await prisma.setting.upsert({
  where: { id: 1 },
  update: {},
  create: { id: 1, shopName: 'Nexora Touch POS' },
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

// Sample recipes. Costs and extra prices are made up - replace them.
const INGREDIENTS = {
  'ING-FLOUR': ['Flour', 'g', 0.06], 'ING-BUTTER': ['Butter', 'g', 0.55], 'ING-YEAST': ['Yeast', 'g', 0.4],
  'ING-SALT': ['Salt', 'g', 0.02], 'ING-CHEESE': ['Cheese', 'g', 0.6], 'ING-ALMOND': ['Almonds', 'g', 0.9],
  'ING-CHOC': ['Chocolate Chips', 'g', 0.7], 'ING-COFFEE': ['Coffee Beans', 'g', 1.2], 'ING-MILK': ['Milk', 'ml', 0.06],
  'ING-SUGAR': ['Sugar', 'g', 0.05],
};
// [ingredient, standard, min, max, step, price per extra step]
const croissant = [
  ['ING-FLOUR', 100, 100, 100, 100, 0], ['ING-BUTTER', 30, 30, 70, 10, 15], ['ING-YEAST', 5, 5, 5, 5, 0],
  ['ING-SALT', 2, 0, 2, 2, 0], ['ING-CHOC', 10, 0, 30, 10, 20], ['ING-CHEESE', 0, 0, 50, 25, 30],
  ['ING-ALMOND', 0, 0, 30, 10, 25],
];
const coffee = [
  ['ING-COFFEE', 18, 18, 36, 18, 40], ['ING-MILK', 150, 0, 250, 50, 10], ['ING-SUGAR', 0, 0, 15, 5, 0],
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
