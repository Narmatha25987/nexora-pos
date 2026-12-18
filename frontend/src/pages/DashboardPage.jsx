import { useEffect, useRef, useState } from 'react';
import { Alert, Box, Button, Chip, IconButton, LinearProgress, Paper, Skeleton, Stack, ToggleButton, ToggleButtonGroup, Tooltip, Typography } from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import AddShoppingCartIcon from '@mui/icons-material/AddShoppingCart';
import BarChartIcon from '@mui/icons-material/BarChart';
import CreditScoreIcon from '@mui/icons-material/CreditScore';
import EggIcon from '@mui/icons-material/EggOutlined';
import PeopleIcon from '@mui/icons-material/PeopleOutline';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import RefreshIcon from '@mui/icons-material/Refresh';
import RestaurantIcon from '@mui/icons-material/SoupKitchenOutlined';
import ShoppingBagIcon from '@mui/icons-material/ShoppingBagOutlined';
import TableRestaurantIcon from '@mui/icons-material/TableRestaurantOutlined';
import TrendingDownIcon from '@mui/icons-material/TrendingDown';
import TrendingUpIcon from '@mui/icons-material/TrendingUp';
import PaymentsIcon from '@mui/icons-material/PaymentsOutlined';
import BakeryDiningIcon from '@mui/icons-material/BakeryDiningOutlined';
import { api } from '../api.js';
import { money } from '../pricing.js';
import { t, locale } from '../i18n.js';

const PAY_LABEL = { cash: 'Cash', card: 'Card', wallet: 'Wallet', credit: 'Credit (unpaid)' }; // shown through t()
const PAY_COLOR = { cash: '#22A06B', card: '#2563EB', wallet: '#8B5CF6', credit: '#E5484D' };
const SERIES = ['#F26B21', '#2563EB', '#22A06B', '#8B5CF6', '#F5A623', '#0E8C99', '#E5484D', '#64748B'];

const greeting = () => { const h = new Date().getHours(); return h < 12 ? t("Good morning") : h < 17 ? t("Good afternoon") : t("Good evening"); };
const niceMax = (v) => {
  if (v <= 0) return 1;
  const pow = 10 ** Math.floor(Math.log10(v));
  const n = v / pow;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * pow;
};
const shortDay = (key, withDate) => {
  const d = new Date(`${key}T00:00:00`);
  return withDate ? d.toLocaleDateString(locale(), { day: '2-digit', month: 'short' }) : d.toLocaleDateString(locale(), { weekday: 'short' });
};

// ---------- small building blocks ----------
function Card({ title, subtitle, action, children, sx }) {
  return (
    <Paper sx={{ p: 2.5, display: 'flex', flexDirection: 'column', minWidth: 0, ...sx }}>
      <Stack direction="row" alignItems="flex-start" justifyContent="space-between" sx={{ mb: 1.5 }}>
        <Box>
          <Typography fontWeight={700}>{title}</Typography>
          {subtitle && <Typography variant="body2" color="text.secondary">{subtitle}</Typography>}
        </Box>
        {action}
      </Stack>
      {children}
    </Paper>
  );
}

function Kpi({ icon: Icon, label, value, hint, tone = 'primary', delta, onClick }) {
  const theme = useTheme();
  const color = tone === 'primary' ? theme.palette.primary.main : theme.palette[tone]?.main || tone;
  const body = (
    <>
      <Stack direction="row" alignItems="center" justifyContent="space-between">
        <Box sx={{ width: 42, height: 42, borderRadius: 2.5, display: 'grid', placeItems: 'center', color, bgcolor: alpha(color, 0.12) }}><Icon /></Box>
        {delta}
      </Stack>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>{label}</Typography>
      <Typography sx={{ fontSize: 26, fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.2 }}>{value}</Typography>
      {hint && <Typography variant="caption" color="text.secondary">{hint}</Typography>}
    </>
  );
  const sx = { p: 2.25, textAlign: 'left', width: '100%', borderRadius: 4, display: 'block', position: 'relative', overflow: 'hidden', '&::after': { content: '""', position: 'absolute', left: 0, right: 0, top: 0, height: 3, background: `linear-gradient(90deg, ${color}, ${alpha(color, 0)})` } };
  return onClick
    ? <Paper component="button" type="button" onClick={onClick} sx={{ ...sx, font: 'inherit', cursor: 'pointer', color: 'inherit', transition: 'transform .2s, box-shadow .2s', '&:hover': { transform: 'translateY(-3px)', boxShadow: `0 14px 26px -14px ${alpha(color, 0.5)}` } }}>{body}</Paper>
    : <Paper sx={sx}>{body}</Paper>;
}

const Empty = ({ text = t("No sales in this period yet.") }) => (
  <Stack alignItems="center" justifyContent="center" spacing={0.5} sx={{ flex: 1, minHeight: 160, color: 'text.secondary' }}>
    <BarChartIcon sx={{ fontSize: 36, opacity: 0.35 }} />
    <Typography variant="body2">{text}</Typography>
  </Stack>
);

// ---------- charts (plain SVG, no extra library) ----------
function TrendChart({ daily, fmt }) {
  const theme = useTheme();
  const main = theme.palette.primary.main;
  const ref = useRef(null);
  const [hover, setHover] = useState(null);
  const W = 640; const H = 250; const L = 8; const R = 8; const T = 18; const B = 30;
  const max = niceMax(Math.max(...daily.map((d) => d.amount), 0));
  const x = (i) => L + (daily.length === 1 ? (W - L - R) / 2 : (i * (W - L - R)) / (daily.length - 1));
  const y = (v) => T + (1 - v / max) * (H - T - B);
  const line = daily.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(d.amount).toFixed(1)}`).join(' ');
  const area = `${line} L${x(daily.length - 1).toFixed(1)},${H - B} L${x(0).toFixed(1)},${H - B} Z`;
  const wide = daily.length > 10;
  const move = (e) => {
    const box = ref.current.getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * W;
    setHover(Math.max(0, Math.min(daily.length - 1, Math.round(((px - L) / (W - L - R)) * (daily.length - 1)))));
  };
  const h = hover == null ? null : daily[hover];
  const tipW = 150; const tipX = h ? Math.max(4, Math.min(W - tipW - 4, x(hover) - tipW / 2)) : 0;
  return (
    <Box sx={{ width: '100%' }}>
      <svg ref={ref} viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={t("Sales per day")} onMouseMove={move} onMouseLeave={() => setHover(null)} style={{ display: 'block', touchAction: 'none' }}>
        <defs>
          <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={main} stopOpacity=".28" /><stop offset="100%" stopColor={main} stopOpacity="0" /></linearGradient>
        </defs>
        {[0, 0.25, 0.5, 0.75, 1].map((g) => (
          <g key={g}>
            <line x1={L} x2={W - R} y1={y(max * g)} y2={y(max * g)} stroke={theme.palette.divider} strokeDasharray={g ? '4 5' : undefined} />
            {g > 0 && <text x={L} y={y(max * g) - 5} fontSize="11" fill="#98A2B3">{fmt(max * g)}</text>}
          </g>
        ))}
        <path d={area} fill="url(#trendFill)" />
        <path d={line} fill="none" stroke={main} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
        {daily.map((d, i) => (!wide || i === hover) && <circle key={d.date} cx={x(i)} cy={y(d.amount)} r={i === hover ? 6 : 4} fill={theme.palette.background.paper} stroke={main} strokeWidth="2.5" />)}
        {daily.map((d, i) => ((wide ? i % 5 === 0 || i === daily.length - 1 : true) && (
          <text key={d.date} x={x(i)} y={H - 9} fontSize="11" fill="#667085" textAnchor={i === 0 ? 'start' : i === daily.length - 1 ? 'end' : 'middle'}>{shortDay(d.date, wide)}</text>
        )))}
        {h && (
          <g pointerEvents="none">
            <line x1={x(hover)} x2={x(hover)} y1={T} y2={H - B} stroke={main} strokeOpacity=".35" />
            <rect x={tipX} y={2} width={tipW} height={42} rx="9" fill="#1F2A3C" />
            <text x={tipX + 10} y={19} fontSize="11" fill="#CBD2DF">{shortDay(h.date, true)} · {h.bills} {h.bills === 1 ? t("bill") : t("bills")}</text>
            <text x={tipX + 10} y={36} fontSize="13" fontWeight="700" fill="#fff">{fmt(h.amount)}</text>
          </g>
        )}
      </svg>
    </Box>
  );
}

function Donut({ items, colorOf, labelOf, fmt, centerLabel }) {
  const total = items.reduce((t, i) => t + i.amount, 0);
  const R = 62; const C = 2 * Math.PI * R;
  const [active, setActive] = useState(null);
  let offset = 0;
  const shown = active == null ? null : items[active];
  return (
    <Stack direction={{ xs: 'column', sm: 'row', xl: 'column' }} spacing={2.5} alignItems="center" justifyContent="center" sx={{ flex: 1 }}>
      <Box sx={{ position: 'relative', width: 170, height: 170, flexShrink: 0 }}>
        <svg viewBox="0 0 160 160" width="170" height="170" role="img" aria-label={t("{0} breakdown", [centerLabel])}>
          <circle cx="80" cy="80" r={R} fill="none" style={{ stroke: 'var(--track)' }} strokeWidth="20" />
          {total > 0 && items.map((it, i) => {
            const len = (it.amount / total) * C;
            const gap = items.length > 1 ? 2.5 : 0;
            const seg = (
              <circle
                key={it.key} cx="80" cy="80" r={R} fill="none" stroke={colorOf(it, i)} strokeWidth={active === i ? 24 : 20}
                strokeDasharray={`${Math.max(len - gap, 0.5)} ${C - Math.max(len - gap, 0.5)}`} strokeDashoffset={-offset} transform="rotate(-90 80 80)"
                style={{ transition: 'stroke-width .15s', cursor: 'pointer' }} onMouseEnter={() => setActive(i)} onMouseLeave={() => setActive(null)}
              />
            );
            offset += len;
            return seg;
          })}
        </svg>
        <Stack alignItems="center" justifyContent="center" sx={{ position: 'absolute', inset: 0, pointerEvents: 'none', textAlign: 'center', px: 3 }}>
          <Typography variant="caption" color="text.secondary" noWrap sx={{ maxWidth: '100%' }}>{shown ? labelOf(shown) : centerLabel}</Typography>
          <Typography fontWeight={800} sx={{ fontSize: 16, lineHeight: 1.2 }}>{fmt(shown ? shown.amount : total)}</Typography>
          {shown && <Typography variant="caption" color="text.secondary">{Math.round((shown.amount / total) * 100)}%</Typography>}
        </Stack>
      </Box>
      <Stack spacing={1} sx={{ minWidth: 0, width: '100%', maxWidth: 280 }}>
        {items.slice(0, 6).map((it, i) => (
          <Stack key={it.key} direction="row" alignItems="center" spacing={1} onMouseEnter={() => setActive(i)} onMouseLeave={() => setActive(null)} sx={{ opacity: active == null || active === i ? 1 : 0.5, transition: 'opacity .15s' }}>
            <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: colorOf(it, i), flexShrink: 0 }} />
            <Typography variant="body2" noWrap sx={{ flex: 1 }}>{labelOf(it)}</Typography>
            <Typography variant="body2" fontWeight={700}>{total ? Math.round((it.amount / total) * 100) : 0}%</Typography>
          </Stack>
        ))}
      </Stack>
    </Stack>
  );
}

function TopProducts({ items, fmt }) {
  const max = Math.max(1, ...items.map((i) => i.amount));
  return (
    <Stack spacing={1.75}>
      {items.map((p, i) => (
        <Box key={p.name}>
          <Stack direction="row" alignItems="baseline" spacing={1}>
            <Typography variant="body2" fontWeight={700} sx={{ width: 18, color: 'text.secondary' }}>{i + 1}</Typography>
            <Typography variant="body2" fontWeight={600} noWrap sx={{ flex: 1 }}>{p.name}</Typography>
            <Typography variant="caption" color="text.secondary">{p.qty} {t("sold")}</Typography>
            <Typography variant="body2" fontWeight={700} sx={{ minWidth: 76, textAlign: 'right' }}>{fmt(p.amount)}</Typography>
          </Stack>
          <Box sx={{ ml: 3, mt: 0.5, height: 8, borderRadius: 4, bgcolor: 'var(--track)', overflow: 'hidden' }}>
            <Box sx={(t) => ({ height: '100%', width: `${Math.max(4, (p.amount / max) * 100)}%`, borderRadius: 4, backgroundImage: `linear-gradient(90deg, ${t.palette.primary.light}, ${t.palette.primary.main})`, transition: 'width .5s ease' })} />
          </Box>
        </Box>
      ))}
    </Stack>
  );
}

// ---------- the page ----------
export default function DashboardPage({ user, can = () => false, onGo }) {
  const [days, setDays] = useState(7);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [stamp, setStamp] = useState(null);
  const alive = useRef(true);

  const load = (n = days) => {
    setLoading(true);
    return api(`/api/dashboard?days=${n}&tz=${new Date().getTimezoneOffset()}`)
      .then((d) => { if (alive.current) { setData(d); setError(''); setStamp(new Date()); } })
      .catch((e) => alive.current && setError(e.message))
      .finally(() => alive.current && setLoading(false));
  };
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    load(days);
    const timer = setInterval(() => { if (document.visibilityState === 'visible') load(days); }, 60_000); // keeps the live numbers fresh
    return () => clearInterval(timer);
  }, [days]);

  const fmt = (n) => (data ? money(n, data) : '');
  const first = (user?.name || '').trim().split(/\s+/)[0] || 'there';
  const today = data?.today;
  const change = today && today.yesterdaySales > 0 ? ((today.sales - today.yesterdaySales) / today.yesterdaySales) * 100 : null;
  const delta = change == null ? null : (
    <Chip size="small" icon={change >= 0 ? <TrendingUpIcon /> : <TrendingDownIcon />} label={`${change >= 0 ? '+' : ''}${change.toFixed(0)}%`} color={change >= 0 ? 'success' : 'error'} />
  );
  const hasSales = data?.daily.some((d) => d.bills > 0);

  const actions = [
    { label: t("New order"), icon: <AddShoppingCartIcon />, show: can('pos.view'), go: () => onGo('sales', 'pos'), primary: true },
    { label: t("Orders"), icon: <ReceiptLongIcon />, show: can('orders.view'), go: () => onGo('sales', 'orders') },
    { label: t("Tables"), icon: <TableRestaurantIcon />, show: can('tables.view'), go: () => onGo('sales', 'tables') },
    { label: t("Products"), icon: <BakeryDiningIcon />, show: can('products.view'), go: () => onGo('masters', 'products') },
    { label: t("Customers"), icon: <PeopleIcon />, show: can('customers.view'), go: () => onGo('masters', 'customers') },
    { label: t("Sales report"), icon: <BarChartIcon />, show: can('reports.view'), go: () => onGo('reports', 'reports') },
  ].filter((a) => a.show);

  return (
    <Box sx={{ height: '100%', overflowY: 'auto', p: { xs: 2, md: 3 } }}>
      <Box sx={{ maxWidth: 1360, mx: 'auto' }}>
        {/* Greeting + chart period */}
        <Stack direction="row" alignItems="center" flexWrap="wrap" rowGap={1.5} columnGap={2} sx={{ mb: 2.5 }}>
          <Box flex={1} minWidth={220}>
            <Typography component="h1" variant="h4" sx={{ fontSize: { xs: 24, md: 30 } }}>{greeting()}, {first}</Typography>
            <Typography color="text.secondary">
              {new Date().toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
              {stamp && (" " + t("· updated {0}", [stamp.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })]))}
            </Typography>
          </Box>
          <ToggleButtonGroup exclusive size="small" value={days} onChange={(e, v) => v && setDays(v)} aria-label={t("Chart period")} sx={{ bgcolor: 'background.paper', '& .MuiToggleButton-root': { textTransform: 'none', fontWeight: 600, px: 2 } }}>
            <ToggleButton value={7}>{t("Last 7 days")}</ToggleButton>
            <ToggleButton value={30}>{t("Last 30 days")}</ToggleButton>
          </ToggleButtonGroup>
          <Tooltip title={t("Refresh")}><span><IconButton aria-label={t("Refresh")} onClick={() => load()} disabled={loading} sx={{ bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider' }}><RefreshIcon /></IconButton></span></Tooltip>
        </Stack>
        {loading && <LinearProgress sx={{ mb: 1, borderRadius: 1 }} />}

        {actions.length > 0 && (
          <Stack direction="row" flexWrap="wrap" gap={1} sx={{ mb: 2.5 }}>
            {actions.map((a) => (
              <Button key={a.label} variant={a.primary ? 'contained' : 'outlined'} startIcon={a.icon} onClick={a.go} sx={{ bgcolor: a.primary ? undefined : 'background.paper' }}>{a.label}</Button>
            ))}
          </Stack>
        )}

        {error && <Alert severity="error" sx={{ mb: 2 }} action={<Button color="inherit" size="small" onClick={() => load()}>{t("Try again")}</Button>}>{error}</Alert>}

        {!data && !error && (
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
            {[0, 1, 2, 3].map((i) => <Skeleton key={i} variant="rounded" height={132} />)}
          </Box>
        )}

        {data && (
          <Stack spacing={2.5}>
            {/* Today */}
            <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
              <Kpi icon={PaymentsIcon} label={t("Today's sales")} value={fmt(today.sales)} delta={delta} hint={today.yesterdaySales > 0 ? t("Yesterday {0}", [fmt(today.yesterdaySales)]) : t("No sales yesterday")} />
              <Kpi icon={ShoppingBagIcon} label={t("Bills today")} value={today.bills} tone="info" hint={today.bills ? t("Paid and billed") : t("Nothing billed yet")} />
              <Kpi icon={ReceiptLongIcon} label={t("Average bill")} value={fmt(today.average)} tone="success" hint={t("Per bill today")} />
              <Kpi icon={CreditScoreIcon} label={t("Credit to collect")} value={fmt(data.creditOutstanding)} tone="error" hint={t("Sold on credit, not yet paid")} onClick={can('customers.view') ? () => onGo('masters', 'customers') : undefined} />
            </Box>

            {/* Live status */}
            <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
              <Kpi icon={RestaurantIcon} label={t("In the kitchen")} value={data.live.kitchen} tone="warning" hint={data.live.kitchen === 1 ? t("order waiting") : t("orders waiting")} onClick={can('orders.view') ? () => onGo('sales', 'orders') : undefined} />
              <Kpi icon={ReceiptLongIcon} label={t("Unpaid bills")} value={data.live.unpaid} tone="secondary" hint={t("Orders still to be paid")} onClick={can('orders.view') ? () => onGo('sales', 'orders') : undefined} />
              <Kpi icon={TableRestaurantIcon} label={t("Tables in use")} value={`${data.live.tablesInUse} / ${data.live.tableCount}`} tone="info" hint={t("Open table orders")} onClick={can('tables.view') ? () => onGo('sales', 'tables') : undefined} />
              <Kpi icon={EggIcon} label={t("Out of stock")} value={data.live.ingredientsOut} tone={data.live.ingredientsOut ? 'error' : 'success'} hint={data.live.ingredientsOut === 1 ? t("ingredient marked unavailable") : t("ingredients marked unavailable")} onClick={can('ingredients.view') ? () => onGo('masters', 'ingredients') : undefined} />
            </Box>

            {/* Charts */}
            <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: '1fr', lg: 'repeat(12, minmax(0, 1fr))' } }}>
              <Card title={t("Sales trend")} subtitle={t("{0} in the last {1} days", [fmt(data.daily.reduce((s, d) => s + d.amount, 0)), data.days])} sx={{ gridColumn: { lg: 'span 8' } }}>
                {hasSales ? <TrendChart daily={data.daily} fmt={fmt} /> : <Empty />}
              </Card>
              <Card title={t("Payment methods")} subtitle={t("How customers paid")} sx={{ gridColumn: { lg: 'span 4' } }}>
                {data.byPayment.length ? <Donut items={data.byPayment} colorOf={(it, i) => PAY_COLOR[it.key] || SERIES[i % SERIES.length]} labelOf={(it) => t(PAY_LABEL[it.key] || it.key)} fmt={fmt} centerLabel={t("Total")} /> : <Empty />}
              </Card>
              <Card title={t("Sales by category")} subtitle={t("Where the money comes from")} sx={{ gridColumn: { lg: 'span 5' } }}>
                {data.byCategory.length ? <Donut items={data.byCategory} colorOf={(it, i) => SERIES[i % SERIES.length]} labelOf={(it) => it.key} fmt={fmt} centerLabel={t("Items sold")} /> : <Empty />}
              </Card>
              <Card title={t("Top products")} subtitle={t("Best sellers by sales value")} sx={{ gridColumn: { lg: 'span 7' } }}>
                {data.topProducts.length ? <TopProducts items={data.topProducts} fmt={fmt} /> : <Empty />}
              </Card>
            </Box>
          </Stack>
        )}
      </Box>
    </Box>
  );
}
