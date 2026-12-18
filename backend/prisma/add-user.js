// Adds or updates a login:  npm run user:add -- <username> "<Full name>" <ROLE> <password>   (ROLE: ADMIN, MANAGER, CASHIER, KITCHEN_STAFF, INVENTORY_MANAGER or ACCOUNTANT)
// An existing username gets the new name, role and password.
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';
import { ROLE_KEYS } from '../../shared/permissions.js';

const [username, name, role, password] = process.argv.slice(2);
if (!username || !name || !ROLE_KEYS.includes(role) || !password || password.length < 6) {
  console.error('Usage: npm run user:add -- <username> "<Full name>" <ROLE> <password, 6+ characters>');
  console.error(`ROLE is one of: ${ROLE_KEYS.join(', ')}`);
  process.exit(1);
}
const prisma = new PrismaClient();
const data = { name, role, passwordHash: await bcrypt.hash(password, 10), isActive: true };
await prisma.user.upsert({ where: { username: username.toLowerCase() }, update: data, create: { username: username.toLowerCase(), ...data } });
console.log(`Saved ${role} login "${username.toLowerCase()}".`);
await prisma.$disconnect();
