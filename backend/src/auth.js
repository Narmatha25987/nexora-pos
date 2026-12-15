import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { BadRequest, Forbidden, Unauthorized } from './errors.js';

export const userJson = (u) => ({ id: u.id, username: u.username, name: u.name, role: u.role });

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
    res.json({ token, user: userJson(user) });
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
    req.user = userJson(user);
    next();
  }));

  app.get('/api/auth/me', (req, res) => res.json(req.user));
}

// Recipes and ingredients can be read by everyone but only changed by an admin or manager.
export function managersMayEdit() {
  return (req, res, next) => {
    if (req.method === 'GET' || ['ADMIN', 'MANAGER'].includes(req.user?.role)) return next();
    next(new Forbidden('Only a manager or admin can change this.'));
  };
}

// Only the listed roles may use these paths at all.
export function onlyRoles(...roles) {
  return (req, res, next) => (roles.includes(req.user?.role) ? next() : next(new Forbidden('You do not have permission to open this.')));
}

// Everyone may read, only an admin may change.
export function adminMayEdit() {
  return (req, res, next) => (req.method === 'GET' || req.user?.role === 'ADMIN' ? next() : next(new Forbidden('Only an admin can change this.')));
}
