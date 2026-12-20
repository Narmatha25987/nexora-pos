import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { BadRequest, Unauthorized } from './errors.js';
import { loadPermissions } from './permissions.js';

export const userJson = (u) => ({ id: u.id, username: u.username, name: u.name, role: u.role, outletId: u.outletId ?? null });

// Compared when the username does not exist, so a wrong user and a wrong password take the same time.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

const MAX_FAILURES = 5;
const LOCK_MS = 60_000;

export function authRoutes(app, prisma, route, jwtSecret) {
  const failures = new Map(); // "username|ip" -> { count, until }

  app.get('/api/health', (req, res) => res.json({ ok: true }));

  app.post('/api/auth/login', route(async (req, res) => {
    const username = String(req.body?.username || '').trim().toLowerCase().slice(0, 60);
    const password = String(req.body?.password || '');
    const remember = req.body?.remember === true;
    if (!username || !password) throw new BadRequest('Enter your username and password.');

    const key = `${username}|${req.ip}`;
    const entry = failures.get(key);
    if (entry && entry.until > Date.now()) {
      throw new BadRequest(`Too many wrong attempts. Try again in ${Math.ceil((entry.until - Date.now()) / 1000)} seconds.`);
    }

    const user = await prisma.user.findUnique({ where: { username } });
    const ok = await bcrypt.compare(password, user?.passwordHash || DUMMY_HASH);
    if (!user || !user.isActive || !ok) {
      const count = (entry?.count || 0) + 1;
      failures.set(key, { count: count >= MAX_FAILURES ? 0 : count, until: count >= MAX_FAILURES ? Date.now() + LOCK_MS : 0 });
      throw new Unauthorized('Invalid username or password.');
    }
    failures.delete(key);
    const token = jwt.sign({ sub: user.id }, jwtSecret, { expiresIn: remember ? '30d' : '12h' });
    res.json({ token, user: { ...userJson(user), permissions: await loadPermissions(prisma, user.role) } });
  }));

  // Everything registered after this line needs a valid token.
  app.use('/api', route(async (req, res, next) => {
    const header = req.headers.authorization || '';
    let id;
    try {
      id = jwt.verify(header.startsWith('Bearer ') ? header.slice(7) : '', jwtSecret).sub;
    } catch {
      throw new Unauthorized('Please log in.');
    }
    // Read on every request so a disabled account or a changed role takes effect at once.
    const user = await prisma.user.findUnique({ where: { id: Number(id) || 0 } });
    if (!user || !user.isActive) throw new Unauthorized('Please log in again.');
    const permissions = await loadPermissions(prisma, user.role);
    req.user = { ...userJson(user), permissions };
    req.permissions = new Set(permissions);
    next();
  }));

  app.get('/api/auth/me', (req, res) => res.json(req.user));

  // Profile endpoints - accessible to all authenticated users
  app.get('/api/profile', (req, res) => {
    res.json({
      id: req.user.id,
      username: req.user.username,
      name: req.user.name,
      role: req.user.role,
    });
  });

  app.post('/api/profile/password', route(async (req, res) => {
    const { oldPassword, newPassword } = req.body || {};
    if (!oldPassword || !newPassword) throw new BadRequest('Enter both passwords.');
    if (newPassword.length < 6) throw new BadRequest('Password must be at least 6 characters.');

    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    const ok = await bcrypt.compare(oldPassword, user.passwordHash);
    if (!ok) throw new Unauthorized('Current password is incorrect.');

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await prisma.user.update({ where: { id: req.user.id }, data: { passwordHash } });
    res.json({ ok: true, message: 'Password changed successfully.' });
  }));
}
