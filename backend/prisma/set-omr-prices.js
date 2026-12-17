// Sets product selling prices (OMR) from the Oman bakery price list, matched by product name.
import { PrismaClient } from '@prisma/client';

const PRICES = {
  'Almond Milk': 0.500,
  'Almond Pain au Chocolat': 1.200,
  'Americano': 0.900,
  'Babyccino': 0.500,
  'Berry Mojito': 1.200,
  'Burger Buns': 0.600,
  'Butter Sourdough Croissant': 1.100,
  'Cappuccino': 1.200,
  'Cheese Croissant': 1.200,
  'Chicken Club Sandwich': 1.800,
  'Chocolate Cake Slice': 1.500,
  'Cinnamon Rolls': 1.000,
  'Classic Mojito': 1.100,
  'Classic Sourdough': 2.500,
  'Croissant Loaf': 2.200,
  'Espresso': 0.800,
  'French Croissant': 0.900,
  'Fresh Orange Juice': 1.000,
  'Green Tea': 0.700,
  'Grilled Veg Sandwich': 1.500,
  'Hot Chocolate': 1.200,
  'Iced Americano': 1.000,
  'Iced Latte': 1.300,
  'Latte': 1.200,
  'Lemon Iced Tea': 0.900,
  'Masala Tea': 0.600,
  'Mediterranean Danish': 1.300,
  'Milk Bread': 1.500,
  'Multigrain Sourdough': 2.800,
  'Oat Milk': 0.500,
  'Olive Sourdough': 3.000,
  'Peach Iced Tea': 0.900,
  'Raspberry Cream Cheese Danish': 1.400,
  'Victorian Cake Slice': 1.600,
  'Water Bottle': 0.300,
};

const prisma = new PrismaClient();
const missing = [];
for (const [name, price] of Object.entries(PRICES)) {
  const { count } = await prisma.product.updateMany({ where: { name }, data: { price } });
  if (!count) missing.push(name);
}
const others = await prisma.product.findMany({ where: { name: { notIn: Object.keys(PRICES) } }, select: { name: true, price: true } });
console.log(`Updated ${Object.keys(PRICES).length - missing.length} products.`);
if (missing.length) console.log(`Not found in the database: ${missing.join(', ')}`);
if (others.length) console.log(`Not in the price list, check these: ${others.map((p) => `${p.name} (${p.price})`).join(', ')}`);
await prisma.$disconnect();
