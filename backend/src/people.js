import bcrypt from 'bcryptjs';
import { BadRequest } from './errors.js';
import { ROLE_KEYS } from '../../shared/permissions.js';
import { userJson } from './auth.js';
import { needs } from './permissions.js';

const text = (value, max) => String(value ?? '').trim().slice(0, max);
const round = (n) => Math.round(n * 1000) / 1000;
const ROLES = ROLE_KEYS;

// Customers master (list with sales, edit) and the Users & Roles master.
export function peopleRoutes(app, prisma, route) {

  // Billed, not cancelled. The POS customer picker keeps using GET/POST /api/customers.
  app.get('/api/customers/all', needs('customers.view'), route(async (req, res) => {
    const billed = { customerId: { not: null }, paymentMethod: { not: null }, status: { not: 'CANCELLED' } };
    const [customers, totals, credit] = await Promise.all([
      prisma.customer.findMany({ orderBy: { name: 'asc' } }),
      prisma.order.groupBy({ by: ['customerId'], where: billed, _count: { _all: true }, _sum: { total: true }, _max: { paidAt: true } }),
      prisma.order.groupBy({ by: ['customerId'], where: { ...billed, paymentMethod: 'credit' }, _sum: { total: true } }),
    ]);
    const t = new Map(totals.map((x) => [x.customerId, x]));
    const c = new Map(credit.map((x) => [x.customerId, x]));
    res.json(customers.map((u) => ({
      id: u.id, name: u.name, mobile: u.mobile, createdAt: u.createdAt,
      bills: t.get(u.id)?._count._all || 0, spent: round(Number(t.get(u.id)?._sum.total || 0)),
      lastVisit: t.get(u.id)?._max.paidAt || null, creditOwing: round(Number(c.get(u.id)?._sum.total || 0)),
    })));
  }));

  app.put('/api/customers/:id', needs('customers.edit'), route(async (req, res) => {
    const name = text(req.body?.name, 80);
    const mobile = String(req.body?.mobile || '').replace(/[\s-]/g, '');
    if (!name || !/^\+?\d{8,15}$/.test(mobile)) throw new BadRequest('Enter a name and a mobile number (8 to 15 digits).');
    try {
      const row = await prisma.customer.update({ where: { id: Number(req.params.id) || 0 }, data: { name, mobile } });
      res.json({ id: row.id, name: row.name, mobile: row.mobile });
    } catch (error) {
      if (error.code === 'P2002') throw new BadRequest('Another customer already has this mobile number.');
      if (error.code === 'P2025') throw new BadRequest('Customer not found.');
      throw error;
    }
  }));

  // ---- Users & Roles (admin only) ----
  const full = (u) => ({ ...userJson(u), isActive: u.isActive, createdAt: u.createdAt });

  app.get('/api/users', needs('users.view'), route(async (req, res) => {
    res.json((await prisma.user.findMany({ orderBy: [{ isActive: 'desc' }, { name: 'asc' }] })).map(full));
  }));

  app.post('/api/users', needs('users.edit'), route(async (req, res) => {
    const username = text(req.body?.username, 40).toLowerCase();
    const name = text(req.body?.name, 60);
    const role = req.body?.role;
    const password = String(req.body?.password || '');
    if (!/^[a-z0-9._-]{3,40}$/.test(username)) throw new BadRequest('Username: 3 to 40 letters, numbers, dot, dash or underscore.');
    if (!name) throw new BadRequest('Enter the full name.');
    if (!ROLES.includes(role)) throw new BadRequest('Choose a role.');
    if (password.length < 6) throw new BadRequest('Password must be at least 6 characters.');
    try {
      const row = await prisma.user.create({ data: { username, name, role, passwordHash: await bcrypt.hash(password, 10) } });
      res.status(201).json(full(row));
    } catch (error) {
      if (error.code === 'P2002') throw new BadRequest('This username is already taken.');
      throw error;
    }
  }));

  app.put('/api/users/:id', needs('users.edit'), route(async (req, res) => {
    const id = Number(req.params.id) || 0;
    const user = await prisma.user.findUnique({ where: { id } });
    if (!user) throw new BadRequest('User not found.');
    const name = text(req.body?.name, 60);
    const role = req.body?.role;
    const isActive = req.body?.isActive !== false;
    const password = String(req.body?.password || '');
    if (!name) throw new BadRequest('Enter the full name.');
    if (!ROLES.includes(role)) throw new BadRequest('Choose a role.');
    if (password && password.length < 6) throw new BadRequest('Password must be at least 6 characters.');
    if (id === req.user.id && (role !== 'ADMIN' || !isActive)) throw new BadRequest('You cannot remove your own admin access.');
    if (user.role === 'ADMIN' && user.isActive && (role !== 'ADMIN' || !isActive)) {
      if ((await prisma.user.count({ where: { role: 'ADMIN', isActive: true } })) <= 1) throw new BadRequest('There must be at least one active admin.');
    }
    const data = { name, role, isActive };
    if (password) data.passwordHash = await bcrypt.hash(password, 10);
    res.json(full(await prisma.user.update({ where: { id }, data })));
  }));
}
