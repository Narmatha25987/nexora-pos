// Sets ingredient purchase units and costs (OMR), matched by ingredient name.
// Assumed: 20 slices in a bread loaf, 500 g in one sponge base. Change them on the Ingredients screen.
import { PrismaClient } from '@prisma/client';

// name: [purchase unit, recipe units in one purchase unit, price of one purchase unit]
const COSTS = {
  'Flour': ['Kg', 1000, 0.350],
  'Butter': ['Kg', 1000, 3.000],
  'Yeast': ['500 g', 500, 1.500],
  'Salt': ['Kg', 1000, 0.200],
  'Cheese': ['Kg', 1000, 3.500],
  'Almonds': ['Kg', 1000, 5.000],
  'Chocolate Chips': ['Kg', 1000, 7.500],
  'Coffee Beans': ['Kg', 1000, 7.000],
  'Milk': ['Litre', 1000, 0.650],
  'Sugar': ['Kg', 1000, 0.440],
  'Olives': ['Kg', 1000, 2.500],
  'Mixed Seeds': ['Kg', 1000, 3.500],
  'Cream Cheese': ['Kg', 1000, 4.000],
  'Raspberry': ['Kg', 1000, 5.000],
  'Tomato': ['Kg', 1000, 0.500],
  'Cinnamon': ['Kg', 1000, 4.000],
  'Sugar Icing': ['Kg', 1000, 1.700],
  'Bread Slices': ['Loaf', 20, 0.700],
  'Mixed Vegetables': ['Kg', 1000, 1.000],
  'Chicken': ['Kg', 1000, 2.000],
  'Mayonnaise': ['Kg', 1000, 1.800],
  'Sponge Base': ['Piece', 500, 2.000],
  'Fresh Cream': ['Litre', 1000, 2.500],
  'Berry Jam': ['Kg', 1000, 2.500],
  'Chocolate Sauce': ['Litre', 1000, 3.000],
  'Cocoa Powder': ['Kg', 1000, 8.000],
  'Ice Cubes': ['Kg', 1000, 0.300],
  'Tea Leaves': ['Kg', 1000, 4.000],
  'Ginger': ['Kg', 1000, 1.000],
  'Green Tea Bag': ['Box (25 bags)', 25, 1.000],
  'Honey': ['Kg', 1000, 3.500],
  'Lemon Juice': ['Litre', 1000, 1.500],
  'Peach Syrup': ['Litre', 1000, 2.500],
  'Mint Leaves': ['Kg', 1000, 2.000],
  'Soda': ['Litre', 1000, 0.400],
  'Berry Syrup': ['Litre', 1000, 2.500],
  'Oranges': ['Kg', 1000, 0.700],
};

const prisma = new PrismaClient();
const missing = [];
for (const [name, [purchaseUnit, factor, price]] of Object.entries(COSTS)) {
  const { count } = await prisma.ingredient.updateMany({ where: { name }, data: { purchaseUnit, factor, costPerUnit: +(price / factor).toFixed(5) } });
  if (!count) missing.push(name);
}
const others = await prisma.ingredient.findMany({ where: { name: { notIn: Object.keys(COSTS) } }, select: { name: true } });
console.log(`Updated ${Object.keys(COSTS).length - missing.length} ingredients.`);
if (missing.length) console.log(`Not found in the database: ${missing.join(', ')}`);
if (others.length) console.log(`Not in your list, cost unchanged: ${others.map((i) => i.name).join(', ')}`);
await prisma.$disconnect();
