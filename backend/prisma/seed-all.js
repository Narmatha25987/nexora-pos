// Master seed script - runs all initialization in order
import { seed } from './seed.js';
import { seedRecipes } from './seed-recipes.js';
import { setOmrPrices } from './set-omr-prices.js';
import { setOmrCosts } from './set-omr-costs.js';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function seedAll() {
  console.log('🌱 Starting complete database initialization...\n');

  try {
    console.log('1️⃣  Creating initial data (products, settings, users)...');
    const result1 = await seed(prisma);
    console.log(`   ✅ ${result1}\n`);

    console.log('2️⃣  Adding sample recipes to products...');
    const result2 = await seedRecipes(prisma);
    console.log(`   ✅ Added recipes to ${result2} products\n`);

    console.log('3️⃣  Setting OMR prices...');
    const result3 = await setOmrPrices(prisma);
    console.log(`   ✅ ${result3}\n`);

    console.log('4️⃣  Setting OMR ingredient costs...');
    const result4 = await setOmrCosts(prisma);
    console.log(`   ✅ ${result4}\n`);

    console.log('✨ Database initialization complete!');
    console.log('📝 Login credentials:');
    console.log('   • Username: admin | Password: Admin@123');
    console.log('   • Username: cashier | Password: Cashier@123\n');
  } catch (error) {
    console.error('❌ Error during seeding:', error.message);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

seedAll();
