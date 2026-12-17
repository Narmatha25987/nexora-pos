import { useEffect, useState } from 'react';
import { Avatar, Box, ButtonBase, Divider, IconButton, Stack, Tooltip, Typography } from '@mui/material';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import HomeOutlinedIcon from '@mui/icons-material/HomeOutlined';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import TableRestaurantIcon from '@mui/icons-material/TableRestaurant';
import Inventory2OutlinedIcon from '@mui/icons-material/Inventory2Outlined';
import SyncOutlinedIcon from '@mui/icons-material/SyncOutlined';
import MenuBookIcon from '@mui/icons-material/MenuBook';
import EggIcon from '@mui/icons-material/Egg';
import BakeryDiningIcon from '@mui/icons-material/BakeryDining';
import PeopleIcon from '@mui/icons-material/People';
import BarChartIcon from '@mui/icons-material/BarChart';
import SettingsIcon from '@mui/icons-material/Settings';
import AdminPanelSettingsOutlinedIcon from '@mui/icons-material/AdminPanelSettingsOutlined';
import LogoutIcon from '@mui/icons-material/Logout';
import { canEditMasters, isAdmin } from './auth.js';
import { sidebarLook, useAccent } from './theme.js';
import App from './App.jsx';
import NexoraLogo from './components/NexoraLogo.jsx';
import CustomersPage from './pages/CustomersPage.jsx';
import IngredientsPage from './pages/IngredientsPage.jsx';
import ProductsPage from './pages/ProductsPage.jsx';
import RecipesPage from './pages/RecipesPage.jsx';
import ReportsPage from './pages/ReportsPage.jsx';
import SettingsPage from './pages/SettingsPage.jsx';
import UsersPage from './pages/UsersPage.jsx';

// [key, label, icon, who may open it, coming later?]: who is 'all', 'manager' (ADMIN or MANAGER) or 'admin'.
// Grouped like the other Nexora POS: sales screens, masters, administration. Each screen appears once.
const GROUPS = [
  {
    label: 'Sales',
    items: [['home', 'Home', <HomeOutlinedIcon />, 'all'], ['orders', 'Orders', <ReceiptLongIcon />, 'all'], ['tables', 'Tables', <TableRestaurantIcon />, 'all']],
  },
  {
    label: 'Masters',
    items: [
      ['customers', 'Customers', <PeopleIcon />, 'manager'], ['products', 'Products', <BakeryDiningIcon />, 'manager'],
      ['ingredients', 'Ingredients', <EggIcon />, 'manager'], ['recipes', 'Recipes', <MenuBookIcon />, 'manager'],
      ['inventory', 'Inventory', <Inventory2OutlinedIcon />, 'manager', true],
    ],
  },
  {
    label: 'Administration',
    items: [
      ['reports', 'Reports', <BarChartIcon />, 'all'], ['users', 'Users & Roles', <AdminPanelSettingsOutlinedIcon />, 'admin'],
      ['settings', 'Settings', <SettingsIcon />, 'all'], ['sync', 'Sync', <SyncOutlinedIcon />, 'admin', true],
    ],
  },
];
// 'home', 'orders' and 'tables' are three views of the same POS screen.
const POS_VIEWS = { home: 'Home', orders: 'Orders', tables: 'Tables' };

export default function Shell({ user, onLogout }) {
  const [page, setPage] = useState('home');
  // Cashiers and managers start with the narrow menu to give the screen more room.
  const [open, setOpen] = useState(() => isAdmin(user));
  // Everyone except admin opens in full screen; Esc (handled by the browser) comes out, Space goes back in.
  useEffect(() => {
    if (isAdmin(user)) return undefined;
    const stop = () => {
      window.removeEventListener('click', enter, true);
      window.removeEventListener('keydown', enter, true);
    };
    function enter(e) {
      if (e?.key === 'Escape') return;
      if (document.fullscreenElement) { stop(); return; }
      // Once it has worked, stop listening so that Esc is not undone by the next click.
      document.documentElement.requestFullscreen?.()?.then(stop, () => {});
    }
    // Space goes back to full screen, except while typing or inside a dialog.
    const onSpace = (e) => {
      if (e.code !== 'Space' || e.repeat || document.fullscreenElement) return;
      if (e.target.closest('input, textarea, [contenteditable="true"], [role="dialog"], .MuiDrawer-root')) return;
      e.preventDefault(); // do not also press the button that has focus
      document.documentElement.requestFullscreen?.()?.catch((err) => console.warn('Full screen refused:', err.message));
    };
    window.addEventListener('keydown', onSpace, true);
    // Works straight after the Log in click. After a page reload the browser waits for the first click or key.
    window.addEventListener('click', enter, true);
    window.addEventListener('keydown', enter, true);
    enter();
    return () => {
      stop();
      window.removeEventListener('keydown', onSpace, true);
      if (document.fullscreenElement) document.exitFullscreen?.()?.catch(() => {});
    };
  }, [user.role]);
  const { accent, sidebar } = useAccent();
  const look = sidebarLook(sidebar, accent);
  // Text and lines follow the sidebar colour: white on dark ones, navy on light ones.
  const ink = look.dark ? '#fff' : '#1F2A3C';
  const faint = look.dark ? 'rgba(255,255,255,.5)' : 'rgba(31,42,60,.55)';
  const line = look.dark ? 'rgba(255,255,255,.15)' : 'rgba(31,42,60,.12)';
  const hover = look.dark ? 'rgba(255,255,255,.1)' : 'rgba(31,42,60,.07)';
  const allowed = (who) => who === 'all' || (who === 'manager' && canEditMasters(user)) || (who === 'admin' && isAdmin(user));

  const item = (key, label, icon, onClick, selected = false, later = false) => (
    <Tooltip key={key} title={later ? `${label} (coming later)` : open ? '' : label} placement="right">
      <span style={{ display: 'block' }}>
      <ButtonBase
        aria-label={label} onClick={onClick} disabled={later}
        sx={{
          width: '100%', height: 42, px: 2, gap: 1.5, justifyContent: open ? 'flex-start' : 'center', borderRadius: 2,
          color: selected ? '#fff' : ink, opacity: later ? 0.4 : 1, bgcolor: selected ? 'primary.main' : 'transparent', '&:hover': { bgcolor: selected ? 'primary.main' : hover },
        }}
      >
        {icon}{open && <Typography fontWeight={600} noWrap>{label}</Typography>}
      </ButtonBase>
      </span>
    </Tooltip>
  );

  const collapseButton = (
    <Tooltip title={open ? 'Collapse menu' : 'Expand menu'} placement="right">
      <IconButton
        aria-label={open ? 'Collapse menu' : 'Expand menu'} onClick={() => setOpen(!open)} size="small"
        sx={{ color: ink, bgcolor: hover, '&:hover': { bgcolor: look.dark ? 'rgba(255,255,255,.22)' : 'rgba(31,42,60,.14)' } }}
      >
        {open ? <ChevronLeftIcon /> : <ChevronRightIcon />}
      </IconButton>
    </Tooltip>
  );

  return (
    <Box sx={{ display: 'flex', height: '100dvh' }}>
      <Box component="nav" sx={{ width: open ? 248 : 72, flexShrink: 0, background: look.css, display: 'flex', flexDirection: 'column', transition: 'width .2s', borderRight: look.dark ? 'none' : '1px solid #E5E7EB' }}>
        {/* Logo with the collapse button beside it (below it when the menu is narrow). */}
        <Stack
          direction={open ? 'row' : 'column'} alignItems="center" justifyContent={open ? 'space-between' : 'center'} spacing={open ? 1 : 1}
          sx={{ px: open ? 1.5 : 0, py: 1.25, minHeight: 64, borderBottom: `1px solid ${line}` }}
        >
          <NexoraLogo size={open ? 38 : 32} showText={open} textColor={ink} />
          {collapseButton}
        </Stack>

        <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto', p: 0.75 }}>
          {GROUPS.map((group, g) => {
            const items = group.items.filter(([, , , who]) => allowed(who));
            if (items.length === 0) return null;
            return (
              <Box key={group.label} sx={{ mb: 0.5 }}>
                {open
                  ? <Typography variant="caption" sx={{ display: 'block', px: 1.5, pt: g ? 1.25 : 0.5, pb: 0.5, color: faint, fontWeight: 700, letterSpacing: 1, textTransform: 'uppercase' }}>{group.label}</Typography>
                  : g > 0 && <Divider sx={{ my: 0.75, borderColor: line }} />}
                <Stack spacing={0.25}>
                  {items.map(([key, label, icon, , later]) => item(key, label, icon, () => setPage(key), page === key, later))}
                </Stack>
              </Box>
            );
          })}
        </Box>

        <Stack spacing={0.25} sx={{ p: 0.75, borderTop: `1px solid ${line}` }}>
          <Tooltip title={`${user.name} (${user.role.toLowerCase()})`} placement="right">
            <Stack direction="row" alignItems="center" spacing={1.5} sx={{ px: open ? 1.5 : 0, justifyContent: open ? 'flex-start' : 'center', color: ink, height: 44 }}>
              <Avatar sx={{ width: 32, height: 32, bgcolor: 'primary.main', fontSize: 15, fontWeight: 800 }}>{user.name.trim().charAt(0).toUpperCase()}</Avatar>
              {open && <Typography fontWeight={700} noWrap>{user.name}</Typography>}
            </Stack>
          </Tooltip>
          {item('logout', 'Log out', <LogoutIcon />, onLogout)}
        </Stack>
      </Box>

      <Box sx={{ flex: 1, minWidth: 0, minHeight: 0 }}>
        <Box sx={{ height: '100%', display: page in POS_VIEWS ? 'block' : 'none' }}>
          <App active={page in POS_VIEWS} view={POS_VIEWS[page] || 'Home'} onView={(v) => setPage(v.toLowerCase())} />
        </Box>
        {page === 'reports' && <ReportsPage />}
        {page === 'customers' && allowed('manager') && <CustomersPage />}
        {page === 'products' && allowed('manager') && <ProductsPage />}
        {page === 'ingredients' && allowed('manager') && <IngredientsPage />}
        {page === 'recipes' && allowed('manager') && <RecipesPage />}
        {page === 'users' && allowed('admin') && <UsersPage user={user} />}
        {page === 'settings' && <SettingsPage user={user} />}
      </Box>
    </Box>
  );
}
