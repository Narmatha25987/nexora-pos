import { useEffect, useMemo, useState } from 'react';
import { Avatar, Badge, Box, Button, ButtonBase, Dialog, DialogActions, DialogContent, DialogTitle, Divider, IconButton, ListItemIcon, Menu, MenuItem, Popover, Stack, Tooltip, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';
import CalendarMonthOutlinedIcon from '@mui/icons-material/CalendarMonthOutlined';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import CloseIcon from '@mui/icons-material/Close';
import DoneAllIcon from '@mui/icons-material/DoneAll';
import LogoutIcon from '@mui/icons-material/Logout';
import NotificationsNoneIcon from '@mui/icons-material/NotificationsNone';
import PersonOutlinedIcon from '@mui/icons-material/PersonOutlined';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import RoomServiceOutlinedIcon from '@mui/icons-material/RoomServiceOutlined';
import SettingsOutlinedIcon from '@mui/icons-material/SettingsOutlined';
import SoupKitchenOutlinedIcon from '@mui/icons-material/SoupKitchenOutlined';
import PauseCircleOutlineIcon from '@mui/icons-material/PauseCircleOutline';
import { api } from '../api.js';
import Breadcrumb from './Breadcrumb.jsx';
import Preferences from './Preferences.jsx';
import ProfileDialog from './ProfileDialog.jsx';
import OrderProgress from './OrderProgress.jsx';
import { t, locale, roleLabel } from '../i18n.js';
import { describeChange, STATUS_LABEL } from '../pricing.js';

const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

// A live clock; the date and time both update without reloading the page.
function useNow(ms = 15_000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), ms); return () => clearInterval(t); }, [ms]);
  return now;
}

// Month grid. Picking a day only highlights it (there is nothing to filter by on this bar); "Today" jumps back.
function Calendar({ now }) {
  const [shown, setShown] = useState(() => new Date(now.getFullYear(), now.getMonth(), 1));
  const [picked, setPicked] = useState(now);
  const first = new Date(shown.getFullYear(), shown.getMonth(), 1);
  const cells = Array.from({ length: 42 }, (_, i) => new Date(first.getFullYear(), first.getMonth(), 1 - first.getDay() + i));
  const step = (n) => setShown(new Date(shown.getFullYear(), shown.getMonth() + n, 1));
  const today = () => { setShown(new Date(now.getFullYear(), now.getMonth(), 1)); setPicked(now); };
  const yearStart = new Date(picked.getFullYear(), 0, 0);
  const dayOfYear = Math.floor((new Date(picked.getFullYear(), picked.getMonth(), picked.getDate()) - yearStart) / 86_400_000);
  return (
    <Box sx={{ p: 2, width: 308 }}>
      <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 1 }}>
        <IconButton size="small" aria-label={t("Previous month")} onClick={() => step(-1)}><ChevronLeftIcon /></IconButton>
        <Typography fontWeight={700}>{shown.toLocaleDateString(locale(), { month: 'long', year: 'numeric' })}</Typography>
        <IconButton size="small" aria-label={t("Next month")} onClick={() => step(1)}><ChevronRightIcon /></IconButton>
      </Stack>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 0.25, textAlign: 'center' }}>
        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <Typography key={i} variant="caption" fontWeight={700} color="text.secondary" sx={{ py: 0.5 }}>{d}</Typography>)}
        {cells.map((d) => {
          const inMonth = d.getMonth() === shown.getMonth();
          const isToday = sameDay(d, now);
          const isPicked = sameDay(d, picked);
          return (
            <ButtonBase
              key={d.toISOString()} onClick={() => setPicked(d)} aria-label={d.toDateString()} aria-pressed={isPicked}
              sx={(t) => ({
                height: 36, borderRadius: '50%', fontSize: 14, fontWeight: isToday || isPicked ? 700 : 500, color: isPicked ? '#fff' : inMonth ? 'text.primary' : '#B5BCCB',
                bgcolor: isPicked ? 'primary.main' : 'transparent', border: isToday && !isPicked ? `1.5px solid ${t.palette.primary.main}` : '1.5px solid transparent',
                '&:hover': { bgcolor: isPicked ? 'primary.main' : alpha(t.palette.primary.main, 0.1) },
              })}
            >{d.getDate()}</ButtonBase>
          );
        })}
      </Box>
      <Divider sx={{ my: 1.5 }} />
      <Stack direction="row" alignItems="center" justifyContent="space-between">
        <Box>
          <Typography variant="body2" fontWeight={700}>{picked.toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'short' })}</Typography>
          <Typography variant="caption" color="text.secondary">{t("Day {0} of the year", [dayOfYear])}</Typography>
        </Box>
        <Button size="small" onClick={today}>{t("Today")}</Button>
      </Stack>
    </Box>
  );
}

// What needs attention, worked out from the orders the person may already see (no separate notification store).
function useAlerts(canSee) {
  const [orders, setOrders] = useState([]);
  useEffect(() => {
    if (!canSee) return undefined;
    let live = true;
    const load = () => { if (document.visibilityState === 'visible') api('/api/orders').then((o) => live && setOrders(o)).catch(() => {}); };
    load();
    const t = setInterval(load, 30_000);
    return () => { live = false; clearInterval(t); };
  }, [canSee]);
  return useMemo(() => {
    const open = orders.filter((o) => !['CANCELLED'].includes(o.status));
    const pick = (fn) => open.filter(fn);
    const items = [
      { key: 'new', icon: <SoupKitchenOutlinedIcon />, tone: '#F5A623', orders: pick((o) => o.status === 'NEW'), text: (n) => (n === 1 ? t("1 new order is waiting for the kitchen") : t("{0} new orders are waiting for the kitchen", [n])) },
      { key: 'ready', icon: <RoomServiceOutlinedIcon />, tone: '#22A06B', orders: pick((o) => o.status === 'READY'), text: (n) => (n === 1 ? t("1 order is ready to serve") : t("{0} orders are ready to serve", [n])) },
      { key: 'unpaid', icon: <ReceiptLongIcon />, tone: '#E5484D', orders: pick((o) => !o.payment && !['HELD', 'COMPLETED'].includes(o.status) && o.status !== 'CANCELLED'), text: (n) => (n === 1 ? t("1 unpaid bill") : t("{0} unpaid bills", [n])) },
      { key: 'held', icon: <PauseCircleOutlineIcon />, tone: '#667085', orders: pick((o) => o.status === 'HELD'), text: (n) => (n === 1 ? t("1 order is on hold") : t("{0} orders are on hold", [n])) },
    ].filter((i) => i.orders.length > 0);
    const badge = new Set(open.filter((o) => o.status === 'NEW' || o.status === 'READY' || (!o.payment && !['HELD', 'COMPLETED'].includes(o.status))).map((o) => o.id)).size;
    return { items, badge };
  }, [orders]);
}

export default function TopBar({ user, has, crumbs, showCrumbs, extra, onLogout, onGo }) {
  const now = useNow();
  const [calAnchor, setCalAnchor] = useState(null);
  const [bellAnchor, setBellAnchor] = useState(null);
  const [openKey, setOpenKey] = useState(null); // the notification whose orders are being shown
  const [userAnchor, setUserAnchor] = useState(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const canSee = has('orders.view') || has('pos.view') || has('tables.view');
  const alerts = useAlerts(canSee);
  const role = roleLabel(user.role);
  const detail = alerts.items.find((a) => a.key === openKey);

  return (
    <Stack direction="row" alignItems="center" spacing={1} sx={{ px: { xs: 1.5, md: 2.5 }, minHeight: 56, overflowX: 'auto', borderBottom: 1, borderColor: 'divider', bgcolor: 'var(--topbar)', backdropFilter: 'blur(10px)', flexShrink: 0 }}>
      <Box flex={1} minWidth={0} sx={{ display: 'none', overflow: 'hidden', '@media (min-width:1000px)': { display: 'block' } }}>{showCrumbs && <Breadcrumb crumbs={crumbs} />}</Box>
      <Box flex={1} sx={{ display: { xs: 'block', md: 'none' } }} />
      {extra}
      <Preferences />

      {/* Date and time; opens the calendar */}
      <Tooltip title={t("Open calendar")}>
        <ButtonBase
          onClick={(e) => setCalAnchor(e.currentTarget)} aria-label={t("Date and time, open calendar")}
          sx={{ gap: 1, px: 1.5, height: 40, borderRadius: 2.5, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper', '&:hover': { borderColor: 'primary.main' } }}
        >
          <CalendarMonthOutlinedIcon sx={{ color: 'primary.main', fontSize: 20 }} />
          <Box sx={{ textAlign: 'left', lineHeight: 1.15 }}>
            <Typography fontWeight={700} fontSize={13}>{now.toLocaleTimeString(locale(), { hour: 'numeric', minute: '2-digit', hour12: true }).toUpperCase()}</Typography>
            <Typography fontSize={11} color="text.secondary" sx={{ display: { xs: 'none', sm: 'block' } }}>{now.toLocaleDateString(locale(), { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })}</Typography>
          </Box>
        </ButtonBase>
      </Tooltip>
      <Popover open={Boolean(calAnchor)} anchorEl={calAnchor} onClose={() => setCalAnchor(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }} slotProps={{ paper: { sx: { mt: 1, borderRadius: 4 } } }}>
        <Calendar now={now} />
      </Popover>

      {/* Notifications */}
      <Tooltip title={t("Notifications")}>
        <IconButton aria-label={alerts.badge ? t("Notifications, {0} need attention", [alerts.badge]) : t("Notifications")} onClick={(e) => setBellAnchor(e.currentTarget)} sx={{ border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper', width: 40, height: 40 }}>
          <Badge color="error" badgeContent={alerts.badge} max={99}><NotificationsNoneIcon /></Badge>
        </IconButton>
      </Tooltip>
      <Popover open={Boolean(bellAnchor)} anchorEl={bellAnchor} onClose={() => setBellAnchor(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }} slotProps={{ paper: { sx: { mt: 1, width: 340, maxWidth: '92vw', borderRadius: 4 } } }}>
        <Box sx={{ p: 2, pb: 1 }}><Typography fontWeight={800}>{t("Notifications")}</Typography></Box>
        {alerts.items.length === 0 ? (
          <Stack alignItems="center" spacing={0.5} sx={{ py: 4, color: 'text.secondary' }}>
            <DoneAllIcon sx={{ fontSize: 34, color: 'success.main' }} />
            <Typography variant="body2" fontWeight={600}>{t("You are all caught up")}</Typography>
            <Typography variant="caption">{canSee ? t("Nothing needs attention right now.") : t("No alerts for your role.")}</Typography>
          </Stack>
        ) : (
          <Stack sx={{ pb: 1 }}>
            {alerts.items.map((a) => (
              <ButtonBase key={a.key} onClick={() => { setBellAnchor(null); setOpenKey(a.key); }} sx={{ justifyContent: 'flex-start', gap: 1.5, px: 2, py: 1.25, textAlign: 'left', '&:hover': { bgcolor: 'action.hover' } }}>
                <Box sx={{ width: 36, height: 36, borderRadius: 2, display: 'grid', placeItems: 'center', color: a.tone, bgcolor: alpha(a.tone, 0.12), flexShrink: 0 }}>{a.icon}</Box>
                <Typography variant="body2" fontWeight={600} flex={1}>{a.text(a.orders.length)}</Typography>
                <ChevronRightIcon fontSize="small" sx={{ color: 'text.disabled' }} />
              </ButtonBase>
            ))}
          </Stack>
        )}
      </Popover>

      {/* The orders behind the chosen notification */}
      <Dialog open={Boolean(detail)} onClose={() => setOpenKey(null)} fullWidth maxWidth="sm">
        {detail && (
          <>
            <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1.5, fontWeight: 800, fontSize: 18 }}>
              <Box sx={{ width: 36, height: 36, borderRadius: 2, display: 'grid', placeItems: 'center', color: detail.tone, bgcolor: alpha(detail.tone, 0.12), flexShrink: 0 }}>{detail.icon}</Box>
              <Box flex={1}>{detail.text(detail.orders.length)}</Box>
              <IconButton size="small" aria-label={t("Close")} onClick={() => setOpenKey(null)}><CloseIcon /></IconButton>
            </DialogTitle>
            <DialogContent dividers sx={{ p: 0 }}>
              <Stack divider={<Divider />}>
                {detail.orders.map((o) => (
                  <Box key={o.id} sx={{ px: 3, py: 1.5 }}>
                    <Stack direction="row" justifyContent="space-between" spacing={1}>
                      <Typography fontWeight={800}>#{o.number} · {o.type === 'TAKEAWAY' ? t("Takeaway") : t("Table {0}", [o.tableNo || '-'])}{o.customerName ? ` · ${o.customerName}` : ''}</Typography>
                      <Typography variant="body2" color="text.secondary" noWrap>{t(STATUS_LABEL[o.status])}</Typography>
                    </Stack>
                    <OrderProgress status={o.status} />
                    {o.lines.map((l) => (
                      <Box key={l.id} mt={0.75}>
                        <Typography variant="body2" fontWeight={600}>{l.name} × {l.qty}</Typography>
                        {l.changes.map((c) => <Typography key={c.recipeItemId} variant="body2" color={c.finalQty === 0 ? 'error' : 'text.secondary'} sx={{ pl: 1 }}>{describeChange(c)}</Typography>)}
                        {l.instructions && <Typography variant="body2" fontStyle="italic" sx={{ pl: 1 }}>“{l.instructions}”</Typography>}
                      </Box>
                    ))}
                    {o.note && <Typography variant="body2" mt={0.75}>{t("Note:")} {o.note}</Typography>}
                  </Box>
                ))}
              </Stack>
            </DialogContent>
            <DialogActions sx={{ px: 3, py: 1.5 }}>
              <Button onClick={() => setOpenKey(null)}>{t("Close")}</Button>
              <Button variant="contained" onClick={() => { setOpenKey(null); onGo('sales', has('orders.view') ? 'orders' : 'pos'); }}>{t("Orders")}</Button>
            </DialogActions>
          </>
        )}
      </Dialog>

      <Divider orientation="vertical" flexItem sx={{ mx: 0.5, my: 1 }} />

      {/* Who is logged in */}
      <ButtonBase onClick={(e) => setUserAnchor(e.currentTarget)} aria-label={t("{0}, {1}. Account menu", [user.name, role])} sx={{ gap: 1.25, pl: 0.5, pr: { xs: 0.5, sm: 1.25 }, py: 0.5, borderRadius: 3, '&:hover': { bgcolor: 'action.hover' } }}>
        <Avatar sx={(t) => ({ width: 38, height: 38, fontWeight: 800, fontSize: 16, backgroundImage: `linear-gradient(135deg, ${t.palette.primary.light}, ${t.palette.primary.main})`, boxShadow: `0 6px 14px -6px ${t.palette.primary.main}` })}>{user.name.trim().charAt(0).toUpperCase()}</Avatar>
        <Box sx={{ textAlign: 'left', lineHeight: 1.2, display: { xs: 'none', sm: 'block' }, maxWidth: 160 }}>
          <Typography fontWeight={700} fontSize={14} noWrap>{user.name}</Typography>
          <Typography fontSize={12} color="text.secondary" noWrap>{role}</Typography>
        </Box>
      </ButtonBase>
      <Menu anchorEl={userAnchor} open={Boolean(userAnchor)} onClose={() => setUserAnchor(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }} slotProps={{ paper: { sx: { mt: 1, minWidth: 230, borderRadius: 4 } } }}>
        <Box sx={{ px: 2, py: 1.25 }}>
          <Typography fontWeight={800}>{user.name}</Typography>
          <Typography variant="body2" color="text.secondary">{role}</Typography>
        </Box>
        <Divider />
        <MenuItem onClick={() => { setUserAnchor(null); setProfileOpen(true); }}>
          <ListItemIcon><PersonOutlinedIcon fontSize="small" /></ListItemIcon>{t("My Profile")}
        </MenuItem>
        {has('settings.view') && (
          <MenuItem onClick={() => { setUserAnchor(null); onGo('administration', 'settings'); }}>
            <ListItemIcon><SettingsOutlinedIcon fontSize="small" /></ListItemIcon>{t("Settings")}
          </MenuItem>
        )}
        <MenuItem onClick={() => { setUserAnchor(null); onLogout(); }} sx={{ color: 'error.main' }}>
          <ListItemIcon><LogoutIcon fontSize="small" color="error" /></ListItemIcon>{t("Log out")}
        </MenuItem>
      </Menu>

      <ProfileDialog open={profileOpen} user={user} onClose={() => setProfileOpen(false)} />
    </Stack>
  );
}
