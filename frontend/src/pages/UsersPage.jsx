import { Fragment, useEffect, useMemo, useState } from 'react';
import {
  Alert, Box, Button, Checkbox, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, IconButton, List, ListItemButton,
  ListItemText, MenuItem, Paper, Stack, Switch, Tab, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tabs, TextField, ToggleButton, ToggleButtonGroup, Tooltip, Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import FullscreenIcon from '@mui/icons-material/Fullscreen';
import FullscreenExitIcon from '@mui/icons-material/FullscreenExit';
import EditIcon from '@mui/icons-material/Edit';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import SaveOutlinedIcon from '@mui/icons-material/SaveOutlined';
import { api } from '../api.js';
import { t } from '../i18n.js';

const EMPTY = { username: '', name: '', role: 'CASHIER', outletId: '', password: '', isActive: true };
// Which column of the permission table a permission sits in.
const PERM_COLUMNS = [
  { id: 'open', label: 'Open page' }, { id: 'create', label: 'Create' }, { id: 'edit', label: 'Edit' }, { id: 'delete', label: 'Delete' },
  { id: 'approve', label: 'Approve / Pay' }, { id: 'other', label: 'Other' },
];
const permColumn = (x) => {
  if (x.kind === 'view') return 'open';
  const action = x.key.split('.').slice(1).join('.');
  if (['create', 'edit', 'delete'].includes(action)) return action;
  if (['approve', 'pay', 'post', 'process', 'close', 'payout'].includes(action)) return 'approve';
  return 'other';
};
const sameSet = (a, b) => a.size === b.size && [...a].every((k) => b.has(k));

export default function UsersPage({ user, can = () => true }) {
  const [tab, setTab] = useState('users');
  const [rows, setRows] = useState([]);
  const [roles, setRoles] = useState([]);
  const [catalog, setCatalog] = useState([]);
  const [outlets, setOutlets] = useState([]);
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');
  const canEditUsers = can('users.edit');

  const loadUsers = () => api('/api/users').then((r) => { setRows(r); setError(''); }).catch((e) => setError(e.message));
  const loadRoles = () => api('/api/roles').then((r) => { setRoles(r.roles); setCatalog(r.catalog); }).catch((e) => setError(e.message));
  useEffect(() => { loadUsers(); loadRoles(); api('/api/outlets').then(setOutlets).catch(() => {}); }, []);
  const mainOutlet = outlets.find((o) => o.isMain);
  const outletName = (id) => (outlets.find((o) => o.id === id) || mainOutlet)?.name || '-';
  const roleOf = (key) => roles.find((r) => r.key === key);

  const save = async (e) => {
    e.preventDefault();
    try {
      await api(form.id ? `/api/users/${form.id}` : '/api/users', { method: form.id ? 'PUT' : 'POST', body: JSON.stringify(form) });
      setForm(null);
      loadUsers();
      loadRoles();
    } catch (err) {
      setError(err.message);
    }
  };
  const self = form?.id === user.id;

  return (
    <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column', gap: 1.5, p: { xs: 2, md: 3 }, minHeight: 0 }}>
      <Stack direction="row" spacing={1.5} alignItems="center">
        <Box flex={1}>
          <Typography variant="h5" color="secondary">{t("Users & Roles")}</Typography>
          <Typography variant="body2" color="text.secondary">{t("Who can log in, and what each role can open and do.")}</Typography>
        </Box>
        {tab === 'users' && canEditUsers && <Button variant="contained" startIcon={<AddIcon />} onClick={() => { setError(''); setForm(EMPTY); }}>{t("Add user")}</Button>}
      </Stack>
      <Tabs value={tab} onChange={(e, v) => { setTab(v); setError(''); }} aria-label={t("Users and roles")} sx={{ borderBottom: 1, borderColor: 'divider', minHeight: 40 }}>
        <Tab value="users" label={t("Users")} />
        <Tab value="roles" label={t("Role permissions")} />
      </Tabs>
      {error && !form && <Alert severity="error" onClose={() => setError('')}>{error}</Alert>}

      {tab === 'users' && (
        <TableContainer component={Paper} sx={{ flex: 1 }}>
          <Table stickyHeader size="small">
            <TableHead><TableRow><TableCell>{t("Name")}</TableCell><TableCell>{t("Username")}</TableCell><TableCell>{t("Role")}</TableCell><TableCell>{t("Outlet")}</TableCell><TableCell>{t("Status")}</TableCell><TableCell /></TableRow></TableHead>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id} hover>
                  <TableCell sx={{ fontWeight: 600 }}>{r.name}{r.id === user.id ? t("(you)") : ''}</TableCell>
                  <TableCell>{r.username}</TableCell>
                  <TableCell>{t(roleOf(r.role)?.label || r.role)}</TableCell>
                  <TableCell>{outletName(r.outletId)}</TableCell>
                  <TableCell><Chip size="small" color={r.isActive ? 'success' : 'default'} label={r.isActive ? t("Active") : t("Disabled")} /></TableCell>
                  <TableCell align="right">{canEditUsers && <IconButton aria-label={t("Edit {0}", [r.name])} onClick={() => { setError(''); setForm({ ...r, outletId: r.outletId ?? '', password: '' }); }}><EditIcon /></IconButton>}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      {tab === 'roles' && <RolePermissions roles={roles} catalog={catalog} canEdit={can('users.roles')} onSaved={loadRoles} />}

      <Dialog open={Boolean(form)} onClose={() => setForm(null)} fullWidth maxWidth="xs">
        {form && (
          <Box component="form" onSubmit={save} autoComplete="off">
            <DialogTitle>{form.id ? t("Edit user") : t("New user")}</DialogTitle>
            <DialogContent>
              {error && <Alert severity="error" sx={{ mb: 1 }}>{error}</Alert>}
              <Stack spacing={1.5} sx={{ pt: 1 }}>
                <TextField label={t("Full name")} required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                <TextField label={t("Username")} required disabled={Boolean(form.id)} value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} helperText={form.id ? t("The username cannot be changed.") : t("Letters, numbers, dot, dash or underscore.")} />
                <TextField select label={t("Role")} disabled={self} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} helperText={t(roleOf(form.role)?.description)}>
                  {roles.map((r) => <MenuItem key={r.key} value={r.key}>{t(r.label)}</MenuItem>)}
                </TextField>
                <TextField select label={t("Outlet")} value={form.outletId} onChange={(e) => setForm({ ...form, outletId: e.target.value })} helperText={t("Orders taken by this person belong to this outlet.")}>
                  <MenuItem value="">{t("Main outlet")}</MenuItem>
                  {outlets.filter((o) => o.isActive && !o.isMain).map((o) => <MenuItem key={o.id} value={o.id}>{o.name}</MenuItem>)}
                </TextField>
                <TextField
                  label={form.id ? t("New password (leave empty to keep)") : t("Password")} type="password" required={!form.id} autoComplete="new-password"
                  value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} helperText={t("At least 6 characters.")}
                />
                <FormControlLabel label={t("Active (turn off to stop this person logging in)")} control={<Switch disabled={self} checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />} />
              </Stack>
            </DialogContent>
            <DialogActions><Button onClick={() => setForm(null)}>{t("Cancel")}</Button><Button type="submit" variant="contained">{t("Save")}</Button></DialogActions>
          </Box>
        )}
      </Dialog>
    </Box>
  );
}

// One role at a time: a list of roles on the left, the pages and actions of the chosen role on the right.
function RolePermissions({ roles, catalog, canEdit, onSaved }) {
  const [roleKey, setRoleKey] = useState('MANAGER');
  const [draft, setDraft] = useState(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [confirm, setConfirm] = useState(null); // { type: 'reset' } or { type: 'switch', to }
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(() => new Set()); // main menus that are expanded; all are folded to begin with
  const [full, setFull] = useState(false);
  const flip = (key) => setOpen((cur) => { const n = new Set(cur); if (n.has(key)) n.delete(key); else n.add(key); return n; });
  useEffect(() => {
    if (!full) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setFull(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [full]);
  const [dense, setDense] = useState(() => localStorage.getItem('touchpos.permDense') === '1'); // Comfortable (big) is the default
  const setDensity = (v) => { if (v === null) return; setDense(v); localStorage.setItem('touchpos.permDense', v ? '1' : '0'); };
  const term = q.trim().toLowerCase();
  const role = roles.find((r) => r.key === roleKey);
  const saved = useMemo(() => new Set(role?.permissions || []), [role]);
  const dirty = !sameSet(draft, saved);
  const locked = Boolean(role?.locked) || !canEdit;
  // What each permission needs, and who needs it, so that ticking or clearing one keeps the others sensible.
  const requires = useMemo(() => Object.fromEntries(catalog.flatMap((g) => g.pages.flatMap((p) => p.permissions.map((x) => [x.key, x.requires])))), [catalog]);

  useEffect(() => { setDraft(new Set(role?.permissions || [])); }, [role]);
  // Leaving the tab with unsaved changes is not blocked, but switching role asks first.
  const choose = (key) => { if (key === roleKey) return; if (dirty) setConfirm({ type: 'switch', to: key }); else { setRoleKey(key); setInfo(''); setError(''); } };

  const toggle = (key, on) => setDraft((current) => {
    const next = new Set(current);
    if (on) {
      next.add(key);
      if (requires[key]) next.add(requires[key]);
    } else {
      next.delete(key);
      for (const [k, need] of Object.entries(requires)) if (need === key) next.delete(k);
    }
    return next;
  });
  const setGroup = (group, on) => group.pages.forEach((p) => p.permissions.forEach((x) => toggle(x.key, on)));

  const run = async (fn, done) => {
    setBusy(true); setError(''); setInfo('');
    try { await fn(); await onSaved(); setInfo(done); } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  const saveChanges = () => run(() => api(`/api/roles/${roleKey}/permissions`, { method: 'PUT', body: JSON.stringify({ permissions: [...draft] }) }), t("{0} permissions saved. They apply to everyone with this role straight away.", [t(role.label)]));
  const resetDefaults = () => run(() => api(`/api/roles/${roleKey}/permissions`, { method: 'DELETE' }), t("{0} is back to the standard permissions.", [t(role.label)]));

  if (!role) return <Box sx={{ p: 4, textAlign: 'center' }}><CircularProgress aria-label={t("Loading roles")} /></Box>;
  return (
    <Box sx={[{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 1.25 }, full && { position: 'fixed', inset: 0, zIndex: 1250, bgcolor: 'background.default', p: 2 }]}>
      {/* The roles sit in a row on top, so the permission table can use the full width. */}
      <Paper sx={{ flexShrink: 0 }}>
        <Tabs value={roleKey} onChange={(_, key) => choose(key)} variant="scrollable" scrollButtons="auto" aria-label={t("Roles")}>
          {roles.map((r) => (
            <Tab
              key={r.key} value={r.key} sx={{ alignItems: 'flex-start', textAlign: 'left', minHeight: 56, textTransform: 'none' }}
              label={
                <Box>
                  <Stack direction="row" spacing={0.75} alignItems="center"><b>{t(r.label)}</b>{r.locked && <LockOutlinedIcon fontSize="inherit" titleAccess={t("Always has every permission")} />}</Stack>
                  <Typography variant="caption" color="text.secondary">{(r.users === 1 ? t("1 user") : t("{0} users", [r.users])) + (r.customized ? ' · ' + t("changed") : '')}</Typography>
                </Box>
              }
            />
          ))}
        </Tabs>
      </Paper>

      <Paper sx={{ display: 'flex', flexDirection: 'column', minHeight: 0, minWidth: 0 }}>
        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap sx={{ px: 1.5, py: 1, borderBottom: 1, borderColor: 'divider' }}>
          <Box flex={1} minWidth={0} sx={{ flexBasis: 200 }}>
            <Typography variant="h6" color="secondary" sx={{ lineHeight: 1.2 }}>{t(role.label)}</Typography>
            <Typography variant="caption" color="text.secondary" noWrap component="div" title={t(role.description)}>{t(role.description)}</Typography>
          </Box>
          {!locked && (
            <>
              <Button startIcon={<RestartAltIcon />} disabled={busy || !role.customized} onClick={() => setConfirm({ type: 'reset' })}>{t("Reset to standard")}</Button>
              <Button disabled={busy || !dirty} onClick={() => setDraft(new Set(saved))}>{t("Discard changes")}</Button>
              <Button variant="contained" startIcon={<SaveOutlinedIcon />} disabled={busy || !dirty} onClick={saveChanges}>{t("Save permissions")}</Button>
            </>
          )}
        </Stack>
        <Box sx={{ px: 1.5, pt: 0.5, '& .MuiAlert-root': { py: 0, mt: 0.5 } }}>
          {role.locked && <Alert severity="info">{t("The administrator always has every permission. This keeps the shop from locking itself out.")}</Alert>}
          {!role.locked && !canEdit && <Alert severity="info">{t("You can see what each role may do, but you do not have permission to change it.")}</Alert>}
          {error && <Alert severity="error" onClose={() => setError('')}>{error}</Alert>}
          {info && <Alert severity="success" onClose={() => setInfo('')}>{info}</Alert>}
          {dirty && <Alert severity="warning" sx={{ mt: info || error ? 1 : 0 }}>{t("You have unsaved changes.")}</Alert>}
        </Box>

        <Stack direction="row" spacing={1.5} alignItems="center" sx={{ px: 1.5, pt: 1 }}>
          <TextField size="small" fullWidth placeholder={t("Find a page")} value={q} onChange={(e) => setQ(e.target.value)} inputProps={{ 'aria-label': t("Find a page") }} />
          <Button size="small" onClick={() => setOpen(new Set(catalog.map((g) => g.key)))} sx={{ flexShrink: 0, whiteSpace: 'nowrap' }}>{t("Expand all")}</Button>
          <Button size="small" onClick={() => setOpen(new Set())} sx={{ flexShrink: 0, whiteSpace: 'nowrap' }}>{t("Collapse all")}</Button>
          <Tooltip title={full ? t("Exit full screen (Esc)") : t("Full screen")}>
            <IconButton onClick={() => setFull(!full)} aria-label={full ? t("Exit full screen (Esc)") : t("Full screen")} color="primary">{full ? <FullscreenExitIcon /> : <FullscreenIcon />}</IconButton>
          </Tooltip>
          <ToggleButtonGroup exclusive size="small" color="primary" value={dense} onChange={(_, v) => setDensity(v)} aria-label={t("Row size")} sx={{ flexShrink: 0 }}>
            <ToggleButton value={false} sx={{ px: 1.5, textTransform: 'none' }}>{t("Comfortable")}</ToggleButton>
            <ToggleButton value={true} sx={{ px: 1.5, textTransform: 'none' }}>{t("Compact")}</ToggleButton>
          </ToggleButtonGroup>
        </Stack>
        {/* One table for every page: a row per page, a column per kind of permission, a sticky header, and a band per module. */}
        <TableContainer sx={{ flex: 1, minHeight: 0, p: 1.5, pt: 1 }}>
          <Table size="small" stickyHeader aria-label={t("Role permissions")} sx={{ '& th, & td': { px: 1, py: dense ? 0.25 : 0.75, fontSize: dense ? 13 : 15 }, '& th': { fontSize: dense ? 12 : 13 }, '& td.perm, & th.perm': { textAlign: 'center', width: dense ? 84 : 100, minWidth: dense ? 84 : 100 } }}>
            <TableHead>
              <TableRow>
                <TableCell>{t("Page")}</TableCell>
                {PERM_COLUMNS.map((c) => <TableCell key={c.id} className={c.id === 'other' ? undefined : 'perm'}><b>{t(c.label)}</b></TableCell>)}
              </TableRow>
            </TableHead>
            <TableBody>
              {catalog.map((group) => {
                const pages = group.pages.filter((p) => !term || t(p.label).toLowerCase().includes(term) || group.label.toLowerCase().includes(term));
                if (pages.length === 0) return null;
                const keys = group.pages.flatMap((p) => p.permissions.map((x) => x.key));
                const allowed = keys.filter((k) => draft.has(k)).length;
                const shown = Boolean(term) || open.has(group.key);
                return (
                  <Fragment key={group.key}>
                  <TableRow hover onClick={() => flip(group.key)} sx={{ cursor: 'pointer' }} aria-expanded={shown}>
                    <TableCell colSpan={PERM_COLUMNS.length + 1} sx={{ bgcolor: 'action.hover', py: dense ? 0.5 : 1 }}>
                      <Stack direction="row" alignItems="center" spacing={1}>
                        {shown ? <ExpandMoreIcon /> : <ChevronRightIcon />}
                        <Typography sx={{ flex: 1, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1 }} color="text.primary">
                          {t(group.label)} <Typography component="span" variant="caption" color="text.secondary" sx={{ textTransform: 'none', letterSpacing: 0, fontWeight: 400 }}>· {t("{0} of {1} allowed", [allowed, keys.length])}</Typography>
                        </Typography>
                        {!locked && <>
                          <Button size="small" onClick={(e) => { e.stopPropagation(); setGroup(group, true); }}>{t("Allow all")}</Button>
                          <Button size="small" onClick={(e) => { e.stopPropagation(); setGroup(group, false); }}>{t("Allow none")}</Button>
                        </>}
                      </Stack>
                    </TableCell>
                  </TableRow>
                  {shown && pages.map((page) => {
                    const cells = Object.fromEntries(PERM_COLUMNS.map((c) => [c.id, page.permissions.filter((x) => permColumn(x) === c.id)]));
                    return (
                      <TableRow key={page.key} hover>
                        <TableCell>
                          <Stack direction="row" spacing={1} alignItems="center">
                            <span>{t(page.label)}</span>
                            {page.status !== 'ready' && <Tooltip title={t("This page is not built yet. The permission is ready for when it is.")}><Chip size="small" variant="outlined" label={page.phase ? t("Phase {0}", [page.phase]) : t("Planned")} /></Tooltip>}
                          </Stack>
                        </TableCell>
                        {PERM_COLUMNS.map((c) => (
                          <TableCell key={c.id} className={c.id === 'other' ? undefined : 'perm'} sx={c.id === 'other' ? { minWidth: 230 } : undefined}>
                            {cells[c.id].length === 0 ? <Typography component="span" color="text.disabled">–</Typography> : c.id === 'other' ? (
                              <Stack direction="row" flexWrap="wrap" useFlexGap columnGap={1.5}>
                                {cells[c.id].map((x) => (
                                  <FormControlLabel
                                    key={x.key} label={<Typography sx={{ fontSize: dense ? 13 : 15 }}>{t(x.label)}</Typography>} sx={{ mr: 0 }}
                                    control={<Checkbox size={dense ? 'small' : 'medium'} disabled={locked} checked={draft.has(x.key)} onChange={(e) => toggle(x.key, e.target.checked)} inputProps={{ 'aria-label': `${t(x.label)} (${t(page.label)})` }} sx={{ py: 0.25 }} />}
                                  />
                                ))}
                              </Stack>
                            ) : cells[c.id].map((x) => (
                              <Tooltip key={x.key} title={t(x.label)} placement="top">
                                <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                                  <Checkbox size={dense ? 'small' : 'medium'} disabled={locked} checked={draft.has(x.key)} onChange={(e) => toggle(x.key, e.target.checked)} inputProps={{ 'aria-label': `${t(x.label)} (${t(page.label)})` }} sx={{ py: 0.25 }} />
                                  {cells[c.id].length > 1 && <Typography variant="caption" color="text.secondary" sx={{ lineHeight: 1.1, mb: 0.5, maxWidth: 88 }}>{t(x.label)}</Typography>}
                                </Box>
                              </Tooltip>
                            ))}
                          </TableCell>
                        ))}
                      </TableRow>
                    );
                  })}
                  </Fragment>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>

      <Dialog open={Boolean(confirm)} onClose={() => setConfirm(null)} maxWidth="xs" fullWidth>
        <DialogTitle>{confirm?.type === 'reset' ? t("Reset {0} to standard?", [t(role.label)]) : t("Discard unsaved changes?")}</DialogTitle>
        <DialogContent>
          <Typography>
            {confirm?.type === 'reset'
              ? t("Your changes to this role are removed and the standard permissions apply again to everyone with this role.")
              : t("The changes to {0} have not been saved and will be lost.", [t(role.label)])}
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirm(null)}>{t("Keep editing")}</Button>
          <Button
            variant="contained" color={confirm?.type === 'reset' ? 'error' : 'primary'}
            onClick={() => {
              const c = confirm; setConfirm(null);
              if (c.type === 'reset') resetDefaults(); else { setRoleKey(c.to); setInfo(''); setError(''); }
            }}
          >
            {confirm?.type === 'reset' ? t("Reset") : t("Discard")}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
