import { NAV_GROUPS } from '../../shared/navigation.js';
import {
  ROLES, defaultPermissions, effectivePermissions, isPermission, isRole, normalizePermissions, permissionCatalog,
} from '../../shared/permissions.js';
import { BadRequest, Forbidden } from './errors.js';

// Read on every request, like the user itself, so a change made by an admin works at once.
export async function loadPermissions(prisma, role) {
  if (role === 'ADMIN') return effectivePermissions('ADMIN');
  const saved = await prisma.rolePermission.findUnique({ where: { role } });
  return effectivePermissions(role, saved?.permissions);
}

const deny = (what) => new Forbidden(what || 'You do not have permission to do this.');

// The person needs every listed permission.
export const needs = (...keys) => (req, res, next) => (keys.every((k) => req.permissions?.has(k)) ? next() : next(deny()));
// The person needs at least one of the listed permissions.
export const needsAny = (...keys) => (req, res, next) => (keys.some((k) => req.permissions?.has(k)) ? next() : next(deny()));
// Reading is open to every logged-in user; changing needs the permission.
export const writesNeed = (key) => (req, res, next) => (req.method === 'GET' || req.permissions?.has(key) ? next() : next(deny('You do not have permission to change this.')));

// Like writesNeed, but any one of the permissions is enough.
export const writesNeedAny = (...keys) => (req, res, next) => (req.method === 'GET' || keys.some((k) => req.permissions?.has(k)) ? next() : next(deny('You do not have permission to change this.')));

// Who did what. Never stops the real work if the log itself fails.
export async function audit(prisma, req, { action, entity, entityId = null, details = {} }) {
  try {
    await prisma.auditLog.create({
      data: { userId: req.user?.id ?? null, username: req.user?.username ?? null, action, entity, entityId: entityId == null ? null : String(entityId), details },
    });
  } catch (error) {
    console.error('Audit log failed:', error.message);
  }
}

// Roles with what they may do, and the permission list the screen draws.
export function roleRoutes(app, prisma, route) {
  const roleOr400 = (role) => {
    if (!isRole(role)) throw new BadRequest('Unknown role.');
    return role;
  };

  app.get('/api/roles', needs('users.view'), route(async (req, res) => {
    const [saved, counts] = await Promise.all([
      prisma.rolePermission.findMany(),
      prisma.user.groupBy({ by: ['role'], _count: { _all: true } }),
    ]);
    const roles = ROLES.map((r) => {
      const row = saved.find((s) => s.role === r.key);
      return {
        ...r, locked: Boolean(r.locked), customized: Boolean(row) && r.key !== 'ADMIN',
        permissions: effectivePermissions(r.key, row?.permissions), defaults: defaultPermissions(r.key),
        users: counts.find((c) => c.role === r.key)?._count._all || 0,
      };
    });
    res.json({ roles, catalog: permissionCatalog(NAV_GROUPS) });
  }));

  app.put('/api/roles/:role/permissions', needs('users.roles'), route(async (req, res) => {
    const role = roleOr400(req.params.role);
    if (role === 'ADMIN') throw new BadRequest('The administrator role always has every permission.');
    const list = req.body?.permissions;
    if (!Array.isArray(list)) throw new BadRequest('Send the list of permissions.');
    const unknown = list.filter((k) => !isPermission(k));
    if (unknown.length) throw new BadRequest(`Unknown permission: ${String(unknown[0]).slice(0, 60)}`);
    const permissions = normalizePermissions(list);
    const before = effectivePermissions(role, (await prisma.rolePermission.findUnique({ where: { role } }))?.permissions);
    await prisma.rolePermission.upsert({
      where: { role }, create: { role, permissions, updatedBy: req.user.username }, update: { permissions, updatedBy: req.user.username },
    });
    await audit(prisma, req, {
      action: 'ROLE_PERMISSIONS_CHANGED', entity: 'Role', entityId: role,
      details: { added: permissions.filter((k) => !before.includes(k)), removed: before.filter((k) => !permissions.includes(k)) },
    });
    res.json({ role, permissions });
  }));

  // Back to the built-in defaults.
  app.delete('/api/roles/:role/permissions', needs('users.roles'), route(async (req, res) => {
    const role = roleOr400(req.params.role);
    if (role === 'ADMIN') throw new BadRequest('The administrator role always has every permission.');
    await prisma.rolePermission.deleteMany({ where: { role } });
    await audit(prisma, req, { action: 'ROLE_PERMISSIONS_RESET', entity: 'Role', entityId: role });
    res.json({ role, permissions: defaultPermissions(role) });
  }));
}
