import { useEffect, useRef, useState } from 'react';
import { Alert, Box, Button, Paper, Stack, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import FullscreenIcon from '@mui/icons-material/Fullscreen';
import FullscreenExitIcon from '@mui/icons-material/FullscreenExit';
import { api } from '../api.js';
import { describeChange, NEXT_STATUS } from '../pricing.js';
import { t, locale } from '../i18n.js';

const COLUMNS = [
  { status: 'NEW', label: 'New', tone: '#F26B21', action: 'Start preparing' },
  { status: 'IN_PREPARATION', label: 'Preparing', tone: '#2563EB', action: 'Mark ready' },
  { status: 'READY', label: 'Ready', tone: '#1E8E5A', action: 'Complete' },
];
// Minutes after which a waiting order turns amber, then red.
const LATE = 10;
const VERY_LATE = 20;
const waited = (m) => (m < 60 ? t("{0} min", [m]) : m < 1440 ? t("{0} h {1} min", [Math.floor(m / 60), m % 60]) : t("{0} d {1} h", [Math.floor(m / 1440), Math.floor((m % 1440) / 60)]));

// The kitchen's screen: covers the whole window, refreshes by itself, and moves an order on with one tap.
export default function KitchenDisplayPage({ can = () => false, onExit }) {
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(null);
  const [now, setNow] = useState(() => Date.now());
  const [full, setFull] = useState(Boolean(document.fullscreenElement));
  const request = useRef(0); // only the newest reply is used, so a slow one cannot bring an old status back

  const load = () => {
    const mine = ++request.current;
    return api('/api/orders')
      .then((list) => { if (mine === request.current) { setOrders(list); setError(''); setNow(Date.now()); } })
      .catch((e) => { if (mine === request.current) { setError(e.message); setNow(Date.now()); } });
  };
  useEffect(() => {
    load();
    const timer = setInterval(load, 5000);
    const onFull = () => setFull(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFull);
    return () => { clearInterval(timer); request.current += 1; document.removeEventListener('fullscreenchange', onFull); };
  }, []);

  const move = async (order) => {
    setBusy(order.id);
    try {
      await api(`/api/orders/${order.id}/status`, { method: 'PATCH', body: JSON.stringify({ status: NEXT_STATUS[order.status] }) });
      await load();
    } catch (e) {
      await load(); // another screen may have moved it already
      setError(e.message);
    }
    setBusy(null);
  };
  const toggleFull = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())?.catch?.(() => {});
  const exit = () => { if (document.fullscreenElement) document.exitFullscreen?.()?.catch?.(() => {}); onExit(); };

  return (
    <Box sx={{ position: 'fixed', inset: 0, zIndex: 1200, bgcolor: 'background.default', display: 'flex', flexDirection: 'column' }}>
      <Stack direction="row" alignItems="center" spacing={1.5} sx={{ px: 2, py: 1.25, borderBottom: 1, borderColor: 'divider', bgcolor: 'background.paper' }}>
        <Button startIcon={<ArrowBackIcon />} onClick={exit}>{t("Back")}</Button>
        <Typography variant="h6" fontWeight={800} flex={1} noWrap>{t("Kitchen display")}</Typography>
        <Typography variant="h6" fontWeight={700}>{new Date(now).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })}</Typography>
        <Button variant="outlined" startIcon={full ? <FullscreenExitIcon /> : <FullscreenIcon />} onClick={toggleFull}>{full ? t("Exit full screen (Esc)") : t("Full screen")}</Button>
      </Stack>
      {error && <Alert severity="error" sx={{ borderRadius: 0 }}>{error}</Alert>}

      <Box sx={{ flex: 1, minHeight: 0, overflow: 'auto', display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(3, minmax(0, 1fr))' }, gridTemplateRows: { md: 'minmax(0, 1fr)' }, gap: 1.5, p: 1.5 }}>
        {COLUMNS.map((col) => {
          const list = (orders || []).filter((o) => o.status === col.status).sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
          return (
            <Box key={col.status} component="section" aria-label={t(col.label)} sx={{ display: 'flex', flexDirection: 'column', minHeight: 0, borderRadius: 3, bgcolor: alpha(col.tone, 0.08) }}>
              <Typography fontWeight={800} fontSize={18} sx={{ px: 2, py: 1, color: '#fff', bgcolor: col.tone, borderRadius: '12px 12px 0 0' }}>{t(col.label)} ({list.length})</Typography>
              <Stack spacing={1.5} sx={{ p: 1.25, overflowY: 'auto', flex: 1 }}>
                {orders && list.length === 0 && <Typography color="text.secondary" textAlign="center" mt={3}>{t("No orders here.")}</Typography>}
                {list.map((o) => {
                  const minutes = Math.max(0, Math.floor((now - new Date(o.createdAt)) / 60000));
                  const age = col.status === 'READY' ? 'text.secondary' : minutes >= VERY_LATE ? 'error.main' : minutes >= LATE ? 'warning.main' : 'text.secondary';
                  return (
                    <Paper key={o.id} sx={{ p: 1.5, borderRadius: 2.5, borderLeft: `6px solid ${col.tone}`, flexShrink: 0 }}>
                      <Stack direction="row" justifyContent="space-between" alignItems="baseline" spacing={1}>
                        <Typography fontSize={22} fontWeight={800}>#{o.number}</Typography>
                        <Typography fontSize={16} fontWeight={800} color={age}>{waited(minutes)}</Typography>
                      </Stack>
                      <Typography fontWeight={700} color="text.secondary">{o.type === 'TAKEAWAY' ? t("Takeaway") : t("Table {0}", [o.tableNo || '-'])}{o.customerName ? ` · ${o.customerName}` : ''}</Typography>
                      {o.lines.map((l) => (
                        <Box key={l.id} mt={1}>
                          <Typography fontSize={19} fontWeight={700} lineHeight={1.3}>{l.qty} × {l.name}</Typography>
                          {l.changes.map((c) => <Typography key={c.recipeItemId} fontSize={16} fontWeight={600} color={c.finalQty === 0 ? 'error.main' : 'text.primary'} sx={{ pl: 2 }}>{describeChange(c)}</Typography>)}
                          {l.instructions && <Typography fontSize={16} fontStyle="italic" color="warning.main" sx={{ pl: 2 }}>“{l.instructions}”</Typography>}
                        </Box>
                      ))}
                      {o.note && <Typography fontWeight={700} mt={1}>{t("Note:")} {o.note}</Typography>}
                      {can('orders.status') && (
                        <Button fullWidth variant="contained" size="large" disabled={busy !== null} onClick={() => move(o)} sx={{ mt: 1.5, minHeight: 52, fontSize: 17, backgroundImage: 'none', bgcolor: col.tone, '&:hover': { bgcolor: col.tone, filter: 'brightness(.92)' } }}>{t(col.action)}</Button>
                      )}
                    </Paper>
                  );
                })}
              </Stack>
            </Box>
          );
        })}
      </Box>
    </Box>
  );
}
