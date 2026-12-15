// Adds or updates a login:  npm run user:add -- <username> "<Full name>" <ADMIN|MANAGER|CASHIER> <password>
// An existing username gets the new name, role and password.
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const [username, name, role, password] = process.argv.slice(2);
if (!username || !name || !['ADMIN', 'MANAGER', 'CASHIER'].includes(role) || !password || password.length < 6) {
  console.error('Usage: npm run user:add -- <username> "<Full name>" <ADMIN|MANAGER|CASHIER> <password, 6+ characters>');
  process.exit(1);
}
const prisma = new PrismaClient();
const data = { name, role, passwordHash: await bcrypt.hash(password, 10), isActive: true };
await prisma.user.upsert({ where: { username: username.toLowerCase() }, update: data, create: { username: username.toLowerCase(), ...data } });
console.log(`Saved ${role} login "${username.toLowerCase()}".`);
await prisma.$disconnect();
