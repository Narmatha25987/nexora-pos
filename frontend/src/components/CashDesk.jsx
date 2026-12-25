import { useEffect, useState } from 'react';
import {
  Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, List, ListItemButton, ListItemIcon, ListItemText, Stack, Switch, TextField, ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material';
import PointOfSaleIcon from '@mui/icons-material/PointOfSale';
import FactCheckIcon from '@mui/icons-material/FactCheck';
import SwapVertIcon from '@mui/icons-material/SwapVert';
import PaymentsIcon from '@mui/icons-material/Payments';
import Inventory2Icon from '@mui/icons-material/Inventory2';
import SyncIcon from '@mui/icons-material/Sync';
import PinIcon from '@mui/icons-material/Pin';
import { api } from '../api.js';
import { money } from '../pricing.js';
import SecretField from './SecretField.jsx';
import CashCount from './CashCount.jsx';
import { t } from '../i18n.js';

const post = (url, body) => api(url, { method: 'POST', body: JSON.stringify(body) });
const Line = ({ label, value, bold }) => (
  <Stack direction="row" justifyContent="space-between" sx={{ py: 0.25 }}>
    <Typography variant="body2" fontWeight={bold ? 700 : 400}>{label}</Typography>
    <Typography variant="body2" fontWeight={bold ? 700 : 400}>{value}</Typography>
  </Stack>
);

// What the cashier must do before taking orders: enter the cash in the drawer (0 is allowed).
export function OpenShiftDialog({ settings, onOpened, onLogout, onSkip }) {
  const [cash, setCash] = useState('');
  const [counts, setCounts] = useState();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try { onOpened(await post('/api/shifts/open', { openingCash: cash })); } catch (err) { setError(err.message); }
    setBusy(false);
  };
  return (
    <Dialog open fullWidth maxWidth="xs">
      <Box component="form" onSubmit={submit}>
        <DialogTitle>{t("Open your shift")}</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" mb={1}>{t("Count the cash in the drawer and enter it. Type 0 if the drawer is empty.")}</Typography>
          {error && <Alert severity="error" sx={{ mb: 1 }}>{error}</Alert>}
          <TextField
            autoFocus fullWidth margin="dense" type="number" label={`${t("Opening cash")} (${settings.currencyCode})`} value={cash}
            onChange={(e) => { setCash(e.target.value); setCounts(undefined); }} inputProps={{ min: 0, step: 'any', inputMode: 'decimal' }}
          />
          <CashCount settings={settings} counts={counts} onChange={(next, total) => { setCounts(next); setCash(total); }} />
        </DialogContent>
        <DialogActions>
          {onSkip && <Button onClick={onSkip} color="inherit">{t("Use another menu")}</Button>}
          {onLogout && <Button onClick={onLogout}>{t("Log out")}</Button>}
          <Button type="submit" variant="contained" disabled={busy || cash === ''}>{t("Open shift")}</Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}

// The Home menu on the POS screen: the till tasks of the sample POS.
export default function CashDesk({ open, onClose, shift, hasPin, reload, settings, can, onUnpaid, onRefreshMenu }) {
  const [screen, setScreen] = useState('home');
  const [type, setType] = useState('OUT');
  const [f, setF] = useState({});
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const [busy, setBusy] = useState(false);
  const [items, setItems] = useState([]);
  const [kind, setKind] = useState('products'); // which list Product availability shows
  const m = (v) => money(v, settings);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  useEffect(() => { if (open) { setScreen('home'); setF({}); setError(''); setDone(''); } }, [open]);
  useEffect(() => {
    if (!open || screen !== 'availability') return undefined;
    let live = true; // a slow reply for the other list must not replace this one
    setItems([]);
    api(kind === 'products' ? '/api/availability/products' : '/api/availability').then((list) => live && setItems(list)).catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [open, screen, kind]);

  const go = (name) => { setScreen(name); setF({}); setError(''); setDone(''); };
  const run = async (fn, after) => {
    setBusy(true); setError('');
    try { const r = await fn(); await reload(); after?.(r); } catch (e) { setError(e.message); }
    setBusy(false);
  };
  const toggle = (i) => run(
    () => api(`/api/availability/${kind}/${i.id}`, { method: 'PATCH', body: JSON.stringify({ available: !i.available }) }),
    (r) => { setItems((list) => list.map((x) => (x.id === r.id ? r : x))); onRefreshMenu(); },
  );

  const tasks = [
    [t("Close Till"), <PointOfSaleIcon />, can('shift.operate'), () => go('close')],
    [t("Cash Spot Check"), <FactCheckIcon />, can('shift.operate'), () => go('check')],
    [t("Drawer Operations"), <SwapVertIcon />, can('shift.operate'), () => go('drawer')],
    [t("House Account Payment"), <PaymentsIcon />, can('orders.pay'), () => { onClose(); onUnpaid(); }],
    [t("Product availability"), <Inventory2Icon />, can('availability.toggle'), () => go('availability')],
    [t("Refresh menu"), <SyncIcon />, true, () => { onRefreshMenu(); setDone(t("Menu refreshed.")); }],
    [t("Set my manager PIN"), <PinIcon />, can('drawer.payout'), () => go('pin')],
  ].filter((x) => x[2]);

  const titles = { home: t("Home"), drawer: t("Drawer Operations"), check: t("Cash Spot Check"), close: t("Close Till"), availability: t("Product availability"), pin: t("Set my manager PIN") };
  const back = screen !== 'home' && <Button onClick={() => go('home')}>{t("Back")}</Button>;

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>{titles[screen]}</DialogTitle>
      <DialogContent>
        {error && <Alert severity="error" sx={{ mb: 1 }}>{error}</Alert>}
        {done && <Alert severity="success" sx={{ mb: 1 }}>{done}</Alert>}

        {screen === 'home' && (
          <>
            {shift && (
              <Box sx={{ background: (theme) => `linear-gradient(135deg, ${theme.palette.primary.main} 0%, ${theme.palette.primary.light} 100%)`, borderRadius: 2, p: 2, mb: 2, color: '#fff' }}>
                <Typography variant="caption" sx={{ color: 'rgba(255,255,255,0.9)' }}>{t("Your shift, opened {0}", [new Date(shift.openedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })])}</Typography>
                <Box sx={{ mt: 1.5, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2 }}>
                  <div>
                    <Typography variant="caption" sx={{ color: 'rgba(255,255,255,0.8)', display: 'block' }}>{t("Opening cash")}</Typography>
                    <Typography fontWeight={700} fontSize={18}>{m(shift.openingCash)}</Typography>
                  </div>
                  <div>
                    <Typography variant="caption" sx={{ color: 'rgba(255,255,255,0.8)', display: 'block' }}>{t("Cash sales")}</Typography>
                    <Typography fontWeight={700} fontSize={18}>{m(shift.cashSales)}</Typography>
                  </div>
                  <div>
                    <Typography variant="caption" sx={{ color: 'rgba(255,255,255,0.8)', display: 'block' }}>{t("Pay in / Out")}</Typography>
                    <Typography fontWeight={700} fontSize={16}>{m(shift.payIn)} / {m(shift.payOut)}</Typography>
                  </div>
                  <div>
                    <Typography variant="caption" sx={{ color: 'rgba(255,255,255,0.8)', display: 'block' }}>{t("Bills")}</Typography>
                    <Typography fontWeight={700} fontSize={18}>{shift.bills}</Typography>
                  </div>
                </Box>
                <Box sx={{ mt: 2, pt: 2, borderTop: '1px solid rgba(255,255,255,0.3)' }}>
                  <Typography variant="caption" sx={{ color: 'rgba(255,255,255,0.8)' }}>{t("Cash that should be in the drawer")}</Typography>
                  <Typography fontWeight={800} fontSize={22}>{m(shift.expectedCash)}</Typography>
                </Box>
              </Box>
            )}
            <Stack spacing={1}>
              {tasks.map(([label, icon], idx) => {
                const colors = ['#F26B21', '#2563EB', '#22A06B', '#8B5CF6', '#E5484D', '#0E8C99', '#F5A623'];
                const color = colors[idx % colors.length];
                return (
                  <ListItemButton
                    key={label}
                    onClick={tasks[idx][3]}
                    sx={{
                      minHeight: 56,
                      borderRadius: 2,
                      border: `2px solid ${color}`,
                      bgcolor: 'background.paper',
                      transition: 'all .2s',
                      '&:hover': { bgcolor: color, color: '#fff', boxShadow: `0 6px 16px ${color}40` },
                      '& .MuiListItemIcon-root': { color: color, transition: 'color .2s' },
                      '&:hover .MuiListItemIcon-root': { color: '#fff' },
                    }}
                  >
                    <ListItemIcon sx={{ minWidth: 40, fontSize: 24 }}>{icon}</ListItemIcon>
                    <ListItemText primary={label} primaryTypographyProps={{ fontWeight: 600 }} />
                  </ListItemButton>
                );
              })}
            </Stack>
          </>
        )}

        {screen === 'drawer' && (
          <>
            <ToggleButtonGroup exclusive fullWidth size="small" color="secondary" value={type} onChange={(_, v) => v && setType(v)} sx={{ mb: 1 }}>
              <ToggleButton value="IN">{t("Pay In")}</ToggleButton>
              <ToggleButton value="OUT">{t("Pay Out")}</ToggleButton>
            </ToggleButtonGroup>
            <TextField fullWidth margin="dense" type="number" label={`${t("Amount")} (${settings.currencyCode})`} value={f.amount ?? ''} onChange={set('amount')} inputProps={{ min: 0, step: 'any', inputMode: 'decimal' }} autoFocus />
            <TextField fullWidth margin="dense" label={t("Reason")} value={f.reason ?? ''} onChange={set('reason')} inputProps={{ maxLength: 200 }} />
            {type === 'OUT' && !can('drawer.payout') && (
              <SecretField fullWidth margin="dense" label={t("Manager PIN")} value={f.pin ?? ''} onChange={set('pin')} inputProps={{ inputMode: 'numeric', maxLength: 6 }} helperText={t("A manager types their PIN to approve a pay out.")} />
            )}
            {shift?.movements?.filter((x) => x.type !== 'CHECK').length > 0 && (
              <Box mt={1.5}>
                <Typography variant="caption" color="text.secondary">{t("This shift")}</Typography>
                {shift.movements.filter((x) => x.type !== 'CHECK').map((x) => (
                  <Line key={x.id} label={`${x.type === 'IN' ? t("Pay In") : t("Pay Out")}: ${x.reason}`} value={`${x.type === 'IN' ? '+' : '−'} ${m(x.amount)}`} />
                ))}
              </Box>
            )}
          </>
        )}

        {screen === 'check' && (
          <>
            <Typography variant="body2" color="text.secondary" mb={1}>{t("Count the cash now. The shift stays open.")}</Typography>
            <TextField fullWidth margin="dense" type="number" label={`${t("Counted cash")} (${settings.currencyCode})`} value={f.counted ?? ''} onChange={(e) => setF({ ...f, counted: e.target.value, counts: undefined })} inputProps={{ min: 0, step: 'any', inputMode: 'decimal' }} autoFocus />
            <CashCount settings={settings} counts={f.counts} onChange={(counts, counted) => setF((now) => ({ ...now, counts, counted }))} />
          </>
        )}

        {screen === 'close' && shift && (
          <>
            <Line label={t("Opening cash")} value={m(shift.openingCash)} />
            <Line label={t("Cash sales")} value={m(shift.cashSales)} />
            <Line label={t("Pay in / Pay out")} value={`${m(shift.payIn)} / ${m(shift.payOut)}`} />
            <Line bold label={t("Cash that should be in the drawer")} value={m(shift.expectedCash)} />
            <TextField fullWidth margin="dense" type="number" label={`${t("Counted cash")} (${settings.currencyCode})`} value={f.counted ?? ''} onChange={(e) => setF({ ...f, counted: e.target.value, counts: undefined })} inputProps={{ min: 0, step: 'any', inputMode: 'decimal' }} autoFocus />
            <CashCount settings={settings} counts={f.counts} onChange={(counts, counted) => setF((now) => ({ ...now, counts, counted }))} />
            {f.counted !== undefined && f.counted !== '' && (() => {
              const diff = Math.round((Number(f.counted) - shift.expectedCash) * 1000) / 1000;
              return diff === 0
                ? <Alert severity="success" sx={{ mt: 1 }}>{t("The drawer balances.")}</Alert>
                : <Alert severity="warning" sx={{ mt: 1 }}>{diff < 0 ? t("Short by {0}", [m(-diff)]) : t("Over by {0}", [m(diff)])}</Alert>;
            })()}
            <TextField fullWidth margin="dense" label={t("Note (needed if the drawer does not balance)")} value={f.note ?? ''} onChange={set('note')} inputProps={{ maxLength: 300 }} />
          </>
        )}

        {screen === 'availability' && (
          <>
            <ToggleButtonGroup exclusive fullWidth size="small" color="secondary" value={kind} onChange={(_, v) => v && setKind(v)} sx={{ mb: 1 }}>
              <ToggleButton value="products">{t("Products")}</ToggleButton>
              <ToggleButton value="ingredients">{t("Ingredients")}</ToggleButton>
            </ToggleButtonGroup>
            <Typography variant="body2" color="text.secondary" mb={1}>{kind === 'products' ? t("Switch off a product that has run out. It cannot be added to an order until you switch it on again.") : t("Switch off an ingredient that has run out. Items that need it show as sold out.")}</Typography>
            {items.length === 0 && <Typography color="text.secondary">{kind === 'products' ? t("No products found.") : t("No ingredients found.")}</Typography>}
            {items.map((i) => (
              <Stack key={i.id} direction="row" alignItems="center" justifyContent="space-between" sx={{ minHeight: 48 }}>
                <Typography>{i.name}</Typography>
                <Stack direction="row" alignItems="center">
                  <Typography variant="caption" color={i.available ? 'success.main' : 'error.main'}>{i.available ? t("Available") : t("Sold out")}</Typography>
                  <Switch checked={i.available} disabled={busy} onChange={() => toggle(i)} />
                </Stack>
              </Stack>
            ))}
          </>
        )}

        {screen === 'pin' && (
          <>
            <Typography variant="body2" color="text.secondary" mb={1}>{hasPin ? t("You already have a PIN. Enter a new one to change it.") : t("Choose a PIN of 4 to 6 digits. Cashiers ask you to type it to approve a pay out.")}</Typography>
            <SecretField fullWidth margin="dense" label={t("New PIN")} value={f.pin ?? ''} onChange={set('pin')} inputProps={{ inputMode: 'numeric', maxLength: 6 }} autoFocus />
            <SecretField fullWidth margin="dense" label={t("Your password")} value={f.password ?? ''} onChange={set('password')} />
          </>
        )}
      </DialogContent>
      <DialogActions>
        {back}
        <Button onClick={onClose}>{t("Close")}</Button>
        {screen === 'drawer' && (
          <Button variant="contained" disabled={busy || !f.amount || !f.reason} onClick={() => run(
            () => post('/api/shifts/current/movement', { type, amount: f.amount, reason: f.reason, managerPin: f.pin }),
            () => { setF({}); setDone(type === 'IN' ? t("Pay In saved.") : t("Pay Out saved.")); },
          )}>{t("Save")}</Button>
        )}
        {screen === 'check' && (
          <Button variant="contained" disabled={busy || f.counted === undefined || f.counted === ''} onClick={() => run(
            () => post('/api/shifts/current/check', { counted: f.counted }),
            (r) => { setF({}); setDone(r.difference === 0 ? t("The drawer balances.") : r.difference < 0 ? t("Short by {0}", [m(-r.difference)]) : t("Over by {0}", [m(r.difference)])); },
          )}>{t("Save count")}</Button>
        )}
        {screen === 'close' && (
          <Button variant="contained" color="error" disabled={busy || f.counted === undefined || f.counted === ''} onClick={() => run(
            () => post('/api/shifts/current/close', { counted: f.counted, note: f.note }),
            () => { onClose(); },
          )}>{t("Close shift")}</Button>
        )}
        {screen === 'pin' && (
          <Button variant="contained" disabled={busy || !f.pin || !f.password} onClick={() => run(
            () => post('/api/me/pin', { pin: f.pin, password: f.password }),
            () => { setF({}); setDone(t("PIN saved.")); },
          )}>{t("Save PIN")}</Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
