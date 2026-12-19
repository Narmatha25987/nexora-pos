import { useEffect, useMemo, useRef, useState } from 'react';
import { Box, Button, ButtonBase, Chip, CircularProgress, IconButton, Stack, Tooltip, Typography, useMediaQuery } from '@mui/material';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import { POS_VIEWS, resolveRoute, routePath, startRoute, visibleNav } from '../../shared/navigation.js';
import { isAdmin, permissionChecker } from './auth.js';
import { sidebarLook, useAccent, useColorMode } from './theme.js';
import { GROUP_ICONS, NAV_ICONS } from './navIcons.jsx';
import App from './App.jsx';
import Breadcrumb from './components/Breadcrumb.jsx';
import ModuleLanding from './components/ModuleLanding.jsx';
import NexoraLogo from './components/NexoraLogo.jsx';
import TopBar from './components/TopBar.jsx';
import CategoriesPage from './pages/CategoriesPage.jsx';
import CustomersPage from './pages/CustomersPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import IngredientsPage from './pages/IngredientsPage.jsx';
import LoyaltyPage from './pages/LoyaltyPage.jsx';
import ModifiersPage from './pages/ModifiersPage.jsx';
import OutletsPage from './pages/OutletsPage.jsx';
import PurchaseRequestsPage from './pages/purchase/PurchaseRequestsPage.jsx';
import PurchaseOrdersPage from './pages/purchase/PurchaseOrdersPage.jsx';
import GrnPage from './pages/purchase/GrnPage.jsx';
import SupplierInvoicesPage from './pages/purchase/SupplierInvoicesPage.jsx';
import PurchaseReturnsPage from './pages/purchase/PurchaseReturnsPage.jsx';
import OutletRequirementsPage from './pages/kitchen/OutletRequirementsPage.jsx';
import ProductionPage from './pages/kitchen/ProductionPage.jsx';
import RmConsumptionPage from './pages/kitchen/RmConsumptionPage.jsx';
import BatchCostingPage from './pages/kitchen/BatchCostingPage.jsx';
import QualityControlPage from './pages/kitchen/QualityControlPage.jsx';
import DistributionPage from './pages/kitchen/DistributionPage.jsx';
import SubKitchenPage from './pages/kitchen/SubKitchenPage.jsx';
import EmployeesPage from './pages/payroll/EmployeesPage.jsx';
import AttendancePage from './pages/payroll/AttendancePage.jsx';
import SalaryPage from './pages/payroll/SalaryPage.jsx';
import PayslipsPage from './pages/payroll/PayslipsPage.jsx';
import PayrollPostingPage from './pages/payroll/PayrollPostingPage.jsx';
import StockOverviewPage from './pages/inventory/StockOverviewPage.jsx';
import OutletStockPage from './pages/inventory/OutletStockPage.jsx';
import StockValuationPage from './pages/inventory/StockValuationPage.jsx';
import StockAdjustmentsPage from './pages/inventory/StockAdjustmentsPage.jsx';
import WastagePage from './pages/inventory/WastagePage.jsx';
import StockTransfersPage from './pages/inventory/StockTransfersPage.jsx';
import StockCountPage from './pages/inventory/StockCountPage.jsx';
import SuppliersPage from './pages/SuppliersPage.jsx';
import UnitsPage from './pages/UnitsPage.jsx';
import PromotionsPage from './pages/PromotionsPage.jsx';
import DiscountsPage from './pages/DiscountsPage.jsx';
import CashRegisterPage from './pages/CashRegisterPage.jsx';
import ProductsPage from './pages/ProductsPage.jsx';
import RecipesPage from './pages/RecipesPage.jsx';
import ReportsPage from './pages/ReportsPage.jsx';
import SettingsPage from './pages/SettingsPage.jsx';
import UsersPage from './pages/UsersPage.jsx';
import { t, roleLabel } from './i18n.js';

// Navigation: the sidebar has the seven main modules; a module opens a landing page of tiles; a tile opens the page.
// The address (#/masters, #/masters/customers) is the single source of truth, so browser back and forward just work.
// The menu itself (groups, pages, who may open what) is in shared/navigation.js and shared/permissions.js.
export default function Shell({ user, onLogout }) {
  const has = useMemo(() => permissionChecker(user), [user.permissions]);
  const groups = useMemo(() => visibleNav(has), [has]);
  // POS, Tables and Orders sit straight in the menu (one touch for billing); every other module keeps its tiles page.
  const entries = useMemo(() => groups.flatMap((g) => {
    const whole = { id: g.key, label: g.label, Icon: GROUP_ICONS[g.key], group: g, page: g.direct ? g.items[0].key : undefined };
    if (g.key !== 'sales') return [whole];
    const direct = ['pos', 'tables', 'orders'].map((k) => g.items.find((i) => i.key === k && i.status === 'ready')).filter(Boolean)
      .map((i) => ({ id: i.key, label: i.label, Icon: NAV_ICONS[i.icon], group: g, page: i.key, exact: true }));
    if (direct.length === 0) return [whole];
    return g.items.some((i) => i.status === 'ready' && !['pos', 'tables', 'orders'].includes(i.key)) ? [...direct, { ...whole, rest: true }] : direct;
  }), [groups]);
  // Cashiers and managers start with the narrow menu to give the screen more room.
  const [wide, setWide] = useState(() => isAdmin(user));
  // On a small screen the menu is always narrow, so the page keeps its room.
  const small = useMediaQuery('(max-width:899px)');
  const open = wide && !small;
  const setOpen = setWide;
  // Name label beside a menu icon while the menu is narrow. Drawn by hand (fixed position) so nothing can clip or hide it.
  const [tip, setTip] = useState(null);
  const tipTimer = useRef(null);
  const showTip = (e, g) => {
    if (open) return;
    const r = e.currentTarget.getBoundingClientRect();
    setTip({ label: g.label, top: r.top + r.height / 2, left: r.right + 10 });
    clearTimeout(tipTimer.current);
    // A finger has no hover: show the name for a moment after the touch.
    if (e.pointerType === 'touch') tipTimer.current = setTimeout(() => setTip(null), 1800);
  };
  const hideTip = (e) => { if (e?.pointerType !== 'touch') setTip(null); };
  useEffect(() => { if (open) setTip(null); }, [open]);
  const [hash, setHash] = useState(() => window.location.hash);
  useEffect(() => {
    const onHash = () => setHash(window.location.hash);
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  // Where the person is. A wrong or not allowed address (or a permission that was taken away) becomes the start page.
  const route = useMemo(() => (user.permissions ? resolveRoute(hash, has) : null), [hash, has, user.permissions]);
  useEffect(() => {
    if (!route) return;
    const want = `#${routePath(route.group, route.page)}`;
    if (window.location.hash !== want) window.history.replaceState(null, '', want);
  }, [route]);
  const go = (group, page) => { window.location.hash = routePath(group, page); };
  const lastPage = useRef({}); // the tile to highlight when coming back to a module
  if (route?.page) lastPage.current[route.group] = route.page;
  const home = () => { const r = startRoute(has); if (r) go(r.group, r.page); };
  const logout = () => { window.history.replaceState(null, '', window.location.pathname); onLogout(); };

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
  const { resolved } = useColorMode();
  const chosenLook = sidebarLook(sidebar, accent);
  // A light sidebar would glare on a dark page, so dark mode uses the navy one instead.
  const look = resolved === 'dark' && !chosenLook.dark ? sidebarLook('navy', accent) : chosenLook;
  // Text and lines follow the sidebar colour: white on dark ones, navy on light ones.
  const ink = look.dark ? '#fff' : '#1F2A3C';
  const faint = look.dark ? 'rgba(255,255,255,.5)' : 'rgba(31,42,60,.55)';
  const line = look.dark ? 'rgba(255,255,255,.15)' : 'rgba(31,42,60,.12)';
  const hover = look.dark ? 'rgba(255,255,255,.1)' : 'rgba(31,42,60,.07)';

  // Permissions arrive with /api/auth/me right after the app starts (older saved logins do not have them yet).
  if (!user.permissions) {
    return (
      <Stack alignItems="center" justifyContent="center" spacing={2} sx={{ height: '100dvh' }}>
        <CircularProgress aria-label={t("Loading your permissions")} />
        <Typography color="text.secondary">{t("Loading your permissions…")}</Typography>
        <Button onClick={logout}>{t("Log out")}</Button>
      </Stack>
    );
  }
  if (groups.length === 0 || !route) {
    return (
      <Stack alignItems="center" justifyContent="center" spacing={2} sx={{ height: '100dvh', p: 3, textAlign: 'center' }}>
        <Typography variant="h6" color="secondary">{t("No pages are available for your role")}</Typography>
        <Typography color="text.secondary">{t("Ask an administrator to give the {0} role access on Users & Roles.", [roleLabel(user.role).toLowerCase()])}</Typography>
        <Button variant="contained" onClick={logout}>{t("Log out")}</Button>
      </Stack>
    );
  }

  const collapseButton = (
    <Tooltip title={open ? t("Collapse menu") : t("Expand menu")} placement="right">
      <IconButton
        aria-label={open ? t("Collapse menu") : t("Expand menu")} onClick={() => setOpen(!open)} size="small"
        sx={{ color: ink, bgcolor: hover, '&:hover': { bgcolor: look.dark ? 'rgba(255,255,255,.22)' : 'rgba(31,42,60,.14)' } }}
      >
        {open ? <ChevronLeftIcon /> : <ChevronRightIcon />}
      </IconButton>
    </Tooltip>
  );

  const group = groups.find((g) => g.key === route.group);
  const page = route.page;
  const posAllowed = ['pos', 'orders', 'tables'].some((k) => has(`${k}.view`));
  const allowedPage = (key) => page === key && has(`${key}.view`);
  const pageItem = group.items.find((i) => i.key === page);
  const crumbs = group.direct ? [{ label: 'Home' }] : [{ label: 'Home', onClick: home }, { label: group.label, onClick: () => go(group.key) }, ...(pageItem ? [{ label: pageItem.label }] : [])];

  return (
    <Box sx={{ display: 'flex', height: '100dvh' }}>
      <Box component="nav" aria-label={t("Main menu")} sx={{ width: open ? 248 : 72, flexShrink: 0, background: look.css, display: 'flex', flexDirection: 'column', transition: 'width .2s', borderRight: look.dark ? 'none' : '1px solid var(--line)', boxShadow: '4px 0 24px -12px rgba(16,24,40,.35)', zIndex: 2 }}>
        {/* Logo with the collapse button beside it (below it when the menu is narrow). */}
        <Stack
          direction={open ? 'row' : 'column'} alignItems="center" justifyContent={open ? 'space-between' : 'center'} spacing={1}
          sx={{ px: open ? 1.5 : 0, py: 1.25, minHeight: 64, borderBottom: `1px solid ${line}` }}
        >
          <NexoraLogo size={open ? 38 : 32} showText={open} textColor={ink} />
          {!small && collapseButton}
        </Stack>

        {/* Only the main modules; their pages are tiles on the module's own landing page. */}
        <Stack component="ul" spacing={0.5} sx={{ flex: 1, minHeight: 0, overflowY: 'auto', p: 1, m: 0, listStyle: 'none' }}>
          {entries.map((g) => {
            const Icon = g.Icon;
            const selected = g.exact ? route.group === g.group.key && route.page === g.page : g.rest ? route.group === g.group.key && !(route.page in POS_VIEWS) : route.group === g.group.key;
            return (
              <li key={g.id}>
                  <ButtonBase
                    aria-label={t(g.label)} aria-current={selected ? 'true' : undefined} onClick={() => { setTip(null); go(g.group.key, g.page); }}
                    onPointerEnter={(e) => showTip(e, g)} onPointerDown={(e) => e.pointerType === 'touch' && showTip(e, g)} onPointerMove={(e) => !tip && showTip(e, g)} onFocus={(e) => showTip(e, g)} onPointerLeave={hideTip} onBlur={() => setTip(null)}
                    title={open ? undefined : t(g.label)}
                    sx={{
                      width: '100%', minHeight: 46, py: 0.75, px: open ? 1.5 : 0, gap: 1.5, justifyContent: open ? 'flex-start' : 'center', textAlign: 'left', borderRadius: 2,
                      color: selected ? '#fff' : ink, bgcolor: selected ? 'primary.main' : 'transparent', transition: 'transform .15s',
                      ...(selected ? { backgroundImage: (t) => `linear-gradient(135deg, ${t.palette.primary.light}, ${t.palette.primary.main})`, boxShadow: (t) => `0 8px 18px -8px ${t.palette.primary.main}` } : {}),
                      '&:hover': { bgcolor: selected ? 'primary.main' : hover, transform: 'translateX(2px)' },
                    }}
                  >
                    <Icon />
                    {open && <Typography fontWeight={600} fontSize={14} lineHeight={1.25}>{t(g.label)}</Typography>}
                  </ButtonBase>
              </li>
            );
          })}
        </Stack>

      </Box>

      {tip && !open && (
        <Box role="tooltip" sx={{ position: 'fixed', top: tip.top, left: tip.left, transform: 'translateY(-50%)', zIndex: 3000, pointerEvents: 'none', bgcolor: '#1F2A3C', color: '#fff', borderRadius: 2, px: 1.5, py: 0.75, boxShadow: '0 6px 20px rgba(0,0,0,.35)', maxWidth: 260 }}>
          <Typography component="div" fontSize={13} fontWeight={700}>{t(tip.label)}</Typography>
        </Box>
      )}

      <Box component="main" sx={{ flex: 1, minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
        {/* Top bar on every screen: breadcrumb, POS view switch, date/time + calendar, notifications, user menu. */}
        <TopBar
          user={user} has={has} crumbs={crumbs} showCrumbs={Boolean(page)} onLogout={logout} onGo={go}
          extra={page in POS_VIEWS && group.items.filter((i) => i.key in POS_VIEWS).map((i) => (
            <Chip key={i.key} clickable label={POS_VIEWS[i.key]} color={page === i.key ? 'primary' : 'default'} onClick={() => go(group.key, i.key)} aria-current={page === i.key ? 'page' : undefined} sx={{ height: 34, px: 0.5 }} />
          ))}
        />
        <Box sx={{ flex: 1, minHeight: 0 }}>
          {/* Stays mounted while the master screens are open, so the current order is not lost. */}
          {posAllowed && (
            <Box sx={{ height: '100%', display: page in POS_VIEWS ? 'block' : 'none' }}>
              <App active={page in POS_VIEWS} view={POS_VIEWS[page] || 'POS'} onView={(v) => go('sales', v.toLowerCase())} can={has} onLogout={logout} />
            </Box>
          )}
          {!page && <ModuleLanding group={group} lastPage={lastPage.current[group.key]} onHome={home} onOpen={(key) => go(group.key, key)} />}
          {allowedPage('dashboard') && <DashboardPage user={user} can={has} onGo={go} />}
          {allowedPage('reports') && <ReportsPage />}
          {allowedPage('customers') && <CustomersPage can={has} />}
          {allowedPage('products') && <ProductsPage can={has} />}
          {allowedPage('ingredients') && <IngredientsPage can={has} />}
          {allowedPage('recipes') && <RecipesPage can={has} />}
          {allowedPage('discounts') && <DiscountsPage can={has} />}
          {allowedPage('cash_register') && <CashRegisterPage can={has} />}
          {allowedPage('promotions') && <PromotionsPage can={has} />}
          {allowedPage('loyalty') && <LoyaltyPage user={user} can={has} />}
          {allowedPage('users') && <UsersPage user={user} can={has} />}
          {allowedPage('settings') && <SettingsPage user={user} />}
          {allowedPage('categories') && <CategoriesPage can={has} />}
          {allowedPage('uom') && <UnitsPage can={has} />}
          {allowedPage('modifiers') && <ModifiersPage can={has} />}
          {allowedPage('suppliers') && <SuppliersPage can={has} />}
          {allowedPage('outlets') && <OutletsPage can={has} />}
          {allowedPage('purchase_requests') && <PurchaseRequestsPage user={user} can={has} />}
          {allowedPage('purchase_orders') && <PurchaseOrdersPage user={user} can={has} />}
          {allowedPage('grn') && <GrnPage user={user} can={has} />}
          {allowedPage('supplier_invoices') && <SupplierInvoicesPage user={user} can={has} />}
          {allowedPage('purchase_returns') && <PurchaseReturnsPage user={user} can={has} />}
          {allowedPage('outlet_requirements') && <OutletRequirementsPage user={user} can={has} />}
          {allowedPage('production') && <ProductionPage user={user} can={has} />}
          {allowedPage('rm_consumption') && <RmConsumptionPage user={user} can={has} />}
          {allowedPage('batch_costing') && <BatchCostingPage user={user} can={has} />}
          {allowedPage('quality_control') && <QualityControlPage user={user} can={has} />}
          {allowedPage('distribution') && <DistributionPage user={user} can={has} />}
          {allowedPage('sub_kitchen') && <SubKitchenPage user={user} can={has} />}
          {allowedPage('employees') && <EmployeesPage can={has} />}
          {allowedPage('attendance') && <AttendancePage can={has} />}
          {allowedPage('salary') && <SalaryPage can={has} />}
          {allowedPage('payslips') && <PayslipsPage />}
          {allowedPage('payroll_posting') && <PayrollPostingPage can={has} />}
          {allowedPage('stock_overview') && <StockOverviewPage user={user} />}
          {allowedPage('outlet_stock') && <OutletStockPage />}
          {allowedPage('stock_valuation') && <StockValuationPage />}
          {allowedPage('stock_adjustments') && <StockAdjustmentsPage user={user} can={has} />}
          {allowedPage('wastage') && <WastagePage user={user} can={has} />}
          {allowedPage('stock_transfers') && <StockTransfersPage user={user} can={has} />}
          {allowedPage('stock_count') && <StockCountPage user={user} can={has} />}
        </Box>
      </Box>
    </Box>
  );
}
