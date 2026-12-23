import { useEffect, useMemo, useState } from 'react';
import {
  Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, IconButton, MenuItem, Paper, Stack, Switch,
  Tab, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tabs, TextField, Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import EditIcon from '@mui/icons-material/Edit';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import HistoryIcon from '@mui/icons-material/History';
import TuneIcon from '@mui/icons-material/Tune';
import { api } from '../api.js';
import { can } from '../auth.js';
import { money, pointsEarned } from '../pricing.js';
import { t, locale } from '../i18n.js';
import { useAsk } from '../components/useDialogs.jsx';

const when = (d) => new Date(d).toLocaleString(locale(), { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const TYPE_LABEL = { EARN: 'Earned', REDEEM: 'Redeemed', WELCOME: 'Welcome points', ADJUST: 'Adjustment' };

const blank = () => ({
  name: '', description: '', status: 'Active', earnPointsOn: 'total-bill', pointsType: 'fixed', pointsValue: 1, billAmount: 1,
  allowPointsRedemption: true, redemptionPoints: 100, redemptionAmount: 1, minimumPointsRequired: 0, maximumDiscountPerBill: 0,
  welcomePointsEnabled: false, welcomePointsValue: 0,
});

function Kpi({ label, value }) {
  return (
    <Paper sx={{ p: 2, flex: 1, minWidth: 160, borderLeft: '4px solid', borderColor: 'primary.main' }}>
      <Typography variant="body2" color="text.secondary">{label}</Typography>
      <Typography variant="h5" sx={{ mt: 0.5 }}>{value}</Typography>
    </Paper>
  );
}

// How a program reads in the list, for example "10 points for every 1.000 OMR".
const earnText = (p, settings) => {
  if (p.earnPointsOn === 'visit') return t("{0} points on every visit", [p.pointsValue]);
  if (p.pointsType === 'percentage') return t("{0}% of the bill as points", [p.pointsValue]);
  return t("{0} points for every {1}", [p.pointsValue, money(p.billAmount, settings)]);
};

export default function LoyaltyPage({ user, can: allowed = () => true }) {
  const canEdit = allowed('loyalty.edit');
  const canDelete = allowed('loyalty.delete');
  const [ask, askNode] = useAsk();
  const admin = can(user, 'loyalty.adjust');
  const [tab, setTab] = useState('programs');
  const [programs, setPrograms] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [settings, setSettings] = useState({ currencyCode: 'OMR', decimals: 3 });
  const [search, setSearch] = useState('');
  const [form, setForm] = useState(null);
  const [history, setHistory] = useState(null); // { customer, rows }
  const [adjust, setAdjust] = useState(null);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => Promise.all([api('/api/loyalty/programs'), api('/api/loyalty/customers'), api('/api/settings')])
    .then(([p, c, s]) => { setPrograms(p); setCustomers(c); setSettings(s); setError(''); }).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  const flag = (key) => (e) => setForm({ ...form, [key]: e.target.checked });

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api(form.id ? `/api/loyalty/programs/${form.id}` : '/api/loyalty/programs', { method: form.id ? 'PUT' : 'POST', body: JSON.stringify(form) });
      setForm(null);
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (row) => {
    if (!(await ask({ title: t("Delete \"{0}\"?", [row.name]), confirmLabel: t("Delete"), danger: true }))) return;
    try {
      const result = await api(`/api/loyalty/programs/${row.id}`, { method: 'DELETE' });
      setInfo(result.message || '');
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  const openHistory = async (customer) => {
    try {
      setHistory({ customer, rows: await api(`/api/loyalty/customers/${customer.id}/history`) });
    } catch (err) {
      setError(err.message);
    }
  };

  const saveAdjust = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api(`/api/loyalty/customers/${adjust.customer.id}/adjust`, { method: 'POST', body: JSON.stringify({ points: Number(adjust.points), note: adjust.note }) });
      setAdjust(null);
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const shownCustomers = useMemo(() => {
    const term = search.trim().toLowerCase();
    return customers.filter((c) => `${c.name} ${c.mobile}`.toLowerCase().includes(term));
  }, [customers, search]);

  const active = programs.filter((p) => p.status === 'Active');
  const issued = programs.reduce((t, p) => t + p.pointsIssued, 0);
  const redeemed = programs.reduce((t, p) => t + p.pointsRedeemed, 0);
  const outstanding = customers.reduce((t, c) => t + c.points, 0);
  const example = form ? pointsEarned({ ...form, pointsValue: Number(form.pointsValue), billAmount: Number(form.billAmount) }, 10) : 0;

  return (
    <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column', gap: 2, p: { xs: 2, md: 3 } }}>
      <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" rowGap={1}>
        <Box flex={1} minWidth={200}>
          <Typography variant="h5" color="secondary">{t("Loyalty points")}</Typography>
          <Typography variant="body2" color="text.secondary">{t("Customers earn points when a bill is paid and can spend them as a discount on a later bill.")}</Typography>
        </Box>
        {tab === 'programs'
          ? canEdit && <Button variant="contained" startIcon={<AddIcon />} onClick={() => { setError(''); setInfo(''); setForm(blank()); }}>{t("Create program")}</Button>
          : <TextField size="small" placeholder={t("Search name or mobile")} value={search} onChange={(e) => setSearch(e.target.value)} sx={{ bgcolor: 'background.paper', minWidth: 240 }} />}
      </Stack>

      <Stack direction="row" spacing={1.5} flexWrap="wrap" useFlexGap>
        <Kpi label={t("Active programs")} value={active.length} />
        <Kpi label={t("Points given")} value={issued.toLocaleString('en-US')} />
        <Kpi label={t("Points redeemed")} value={redeemed.toLocaleString('en-US')} />
        <Kpi label={t("Points held by customers")} value={outstanding.toLocaleString('en-US')} />
      </Stack>

      {error && !form && !adjust && <Alert severity="error" onClose={() => setError('')}>{error}</Alert>}
      {info && <Alert severity="info" onClose={() => setInfo('')}>{info}</Alert>}
      {active.length === 0 && tab === 'programs' && (
        <Alert severity="warning">{t("No program is active, so customers are not earning points. Create one or switch one on.")}</Alert>
      )}

      <Tabs value={tab} onChange={(e, v) => setTab(v)}>
        <Tab value="programs" label={t("Programs")} />
        <Tab value="customers" label={t("Customer points")} />
      </Tabs>

      {tab === 'programs' ? (
        <TableContainer component={Paper} sx={{ flex: 1 }}>
          <Table stickyHeader size="small">
            <TableHead>
              <TableRow>
                <TableCell>{t("Code")}</TableCell><TableCell>{t("Program")}</TableCell><TableCell>{t("Earning")}</TableCell><TableCell>{t("Redeeming")}</TableCell>
                <TableCell align="right">{t("Given")}</TableCell><TableCell align="right">{t("Redeemed")}</TableCell><TableCell>{t("Status")}</TableCell><TableCell />
              </TableRow>
            </TableHead>
            <TableBody>
              {programs.map((p) => (
                <TableRow key={p.id} hover>
                  <TableCell>{p.code}</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>{p.name}{p.welcomePointsEnabled && <Chip size="small" sx={{ ml: 1 }} label={t("Welcome {0}", [p.welcomePointsValue])} />}</TableCell>
                  <TableCell>{earnText(p, settings)}</TableCell>
                  <TableCell>
                    {p.allowPointsRedemption
                      ? t("{0} points = {1}{2}{3}", [p.redemptionPoints, money(p.redemptionAmount, settings), p.minimumPointsRequired ? t(", min {0}", [p.minimumPointsRequired]) : '', p.maximumDiscountPerBill ? t(", max {0} a bill", [money(p.maximumDiscountPerBill, settings)]) : ''])
                      : t("Not allowed")}
                  </TableCell>
                  <TableCell align="right">{p.pointsIssued}</TableCell>
                  <TableCell align="right">{p.pointsRedeemed}</TableCell>
                  <TableCell><Chip size="small" label={t(p.status)} color={p.status === 'Active' ? 'success' : 'default'} /></TableCell>
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                    {canEdit && <IconButton aria-label={t("Edit {0}", [p.name])} onClick={() => { setError(''); setForm({ ...blank(), ...p }); }}><EditIcon /></IconButton>}
                    {canDelete && <IconButton aria-label={t("Delete {0}", [p.name])} color="error" onClick={() => remove(p)}><DeleteOutlineIcon /></IconButton>}
                  </TableCell>
                </TableRow>
              ))}
              {programs.length === 0 && <TableRow><TableCell colSpan={8} align="center" sx={{ py: 4, color: 'text.secondary' }}>{t("No loyalty program yet. Tap \"Create program\".")}</TableCell></TableRow>}
            </TableBody>
          </Table>
        </TableContainer>
      ) : (
        <TableContainer component={Paper} sx={{ flex: 1 }}>
          <Table stickyHeader size="small">
            <TableHead>
              <TableRow>
                <TableCell>{t("Customer")}</TableCell><TableCell>{t("Mobile")}</TableCell><TableCell align="right">{t("Earned")}</TableCell>
                <TableCell align="right">{t("Redeemed")}</TableCell><TableCell align="right">{t("Balance")}</TableCell><TableCell />
              </TableRow>
            </TableHead>
            <TableBody>
              {shownCustomers.map((c) => (
                <TableRow key={c.id} hover>
                  <TableCell sx={{ fontWeight: 600 }}>{c.name}</TableCell>
                  <TableCell>{c.mobile}</TableCell>
                  <TableCell align="right">{c.earned}</TableCell>
                  <TableCell align="right">{c.redeemed}</TableCell>
                  <TableCell align="right" sx={{ fontWeight: 700 }}>{c.points}</TableCell>
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                    <IconButton aria-label={t("History of {0}", [c.name])} onClick={() => openHistory(c)}><HistoryIcon /></IconButton>
                    {admin && <IconButton aria-label={t("Adjust points of {0}", [c.name])} onClick={() => { setError(''); setAdjust({ customer: c, points: '', note: '' }); }}><TuneIcon /></IconButton>}
                  </TableCell>
                </TableRow>
              ))}
              {shownCustomers.length === 0 && <TableRow><TableCell colSpan={6} align="center" sx={{ py: 4, color: 'text.secondary' }}>{t("No customers found.")}</TableCell></TableRow>}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      <Dialog open={Boolean(form)} onClose={() => setForm(null)} fullWidth maxWidth="md">
        {form && (
          <Box component="form" onSubmit={save}>
            <DialogTitle>{form.id ? t("Edit program {0}", [form.code]) : t("Create loyalty program")}</DialogTitle>
            <DialogContent>
              <Stack spacing={2} sx={{ mt: 0.5 }}>
                {error && <Alert severity="error">{error}</Alert>}
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems="center">
                  <TextField label={t("Program name")} required value={form.name} onChange={set('name')} inputProps={{ maxLength: 80 }} sx={{ flex: 2 }} />
                  <FormControlLabel control={<Switch checked={form.status === 'Active'} onChange={(e) => setForm({ ...form, status: e.target.checked ? 'Active' : 'Inactive' })} />} label={t("Active")} />
                </Stack>
                <TextField label={t("Description (optional)")} value={form.description} onChange={set('description')} inputProps={{ maxLength: 300 }} />

                <Typography variant="subtitle2">{t("Earning points")}</Typography>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                  <TextField select label={t("Points are earned")} value={form.earnPointsOn} onChange={set('earnPointsOn')} sx={{ flex: 1 }}>
                    <MenuItem value="total-bill">{t("On the bill amount")}</MenuItem>
                    <MenuItem value="visit">{t("On every visit (same points each bill)")}</MenuItem>
                  </TextField>
                  {form.earnPointsOn === 'total-bill' && (
                    <TextField select label={t("Calculated as")} value={form.pointsType} onChange={set('pointsType')} sx={{ flex: 1 }}>
                      <MenuItem value="fixed">{t("Points per amount spent")}</MenuItem>
                      <MenuItem value="percentage">{t("% of the bill as points")}</MenuItem>
                    </TextField>
                  )}
                </Stack>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                  <TextField label={form.earnPointsOn === 'visit' ? t("Points per visit") : form.pointsType === 'percentage' ? t("Percent") : t("Points")} type="number" required value={form.pointsValue} slotProps={{ htmlInput: { min: 0, step: 'any' } }} onChange={set('pointsValue')} sx={{ flex: 1 }} />
                  {form.earnPointsOn === 'total-bill' && form.pointsType === 'fixed' && (
                    <TextField label={t("For every ({0})", [settings.currencyCode])} type="number" required value={form.billAmount} slotProps={{ htmlInput: { min: 0, step: 'any' } }} onChange={set('billAmount')} sx={{ flex: 1 }} />
                  )}
                </Stack>
                <Typography variant="body2" color="text.secondary">{t("Example: a bill of {0} earns {1} points.", [money(10, settings), example])}</Typography>

                <Typography variant="subtitle2">{t("Spending points")}</Typography>
                <FormControlLabel control={<Switch checked={form.allowPointsRedemption} onChange={flag('allowPointsRedemption')} />} label={t("Customers can spend points as a discount")} />
                {form.allowPointsRedemption && (
                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                    <TextField label={t("Points")} type="number" required value={form.redemptionPoints} slotProps={{ htmlInput: { min: 1, step: 1 } }} onChange={set('redemptionPoints')} sx={{ flex: 1 }} />
                    <TextField label={t("are worth ({0})", [settings.currencyCode])} type="number" required value={form.redemptionAmount} slotProps={{ htmlInput: { min: 0, step: 'any' } }} onChange={set('redemptionAmount')} sx={{ flex: 1 }} />
                    <TextField label={t("Minimum points to spend")} type="number" value={form.minimumPointsRequired} slotProps={{ htmlInput: { min: 0, step: 1 } }} onChange={set('minimumPointsRequired')} sx={{ flex: 1 }} />
                    <TextField label={t("Max discount a bill ({0}, 0 = none)", [settings.currencyCode])} type="number" value={form.maximumDiscountPerBill} slotProps={{ htmlInput: { min: 0, step: 'any' } }} onChange={set('maximumDiscountPerBill')} sx={{ flex: 1 }} />
                  </Stack>
                )}

                <Stack direction="row" spacing={2} alignItems="center">
                  <FormControlLabel control={<Switch checked={form.welcomePointsEnabled} onChange={flag('welcomePointsEnabled')} />} label={t("Welcome points on the first paid bill")} />
                  {form.welcomePointsEnabled && <TextField size="small" label={t("Welcome points")} type="number" required value={form.welcomePointsValue} slotProps={{ htmlInput: { min: 1, step: 1 } }} onChange={set('welcomePointsValue')} />}
                </Stack>
              </Stack>
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setForm(null)}>{t("Cancel")}</Button>
              <Button type="submit" variant="contained" disabled={busy}>{form.id ? t("Save changes") : t("Create program")}</Button>
            </DialogActions>
          </Box>
        )}
      </Dialog>

      <Dialog open={Boolean(history)} onClose={() => setHistory(null)} fullWidth maxWidth="sm">
        {history && (
          <>
            <DialogTitle>{t("Points history: {0} (balance {1})", [history.customer.name, history.customer.points])}</DialogTitle>
            <DialogContent>
              <Table size="small">
                <TableHead><TableRow><TableCell>{t("When")}</TableCell><TableCell>{t("What")}</TableCell><TableCell align="right">{t("Points")}</TableCell><TableCell align="right">{t("Balance")}</TableCell></TableRow></TableHead>
                <TableBody>
                  {history.rows.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell>{when(r.createdAt)}</TableCell>
                      <TableCell>{t(TYPE_LABEL[r.type] || r.type)}{r.billNumber ? (" " + t("(bill #{0})", [r.billNumber])) : ''}{r.note && r.type === 'ADJUST' ? `: ${r.note}` : ''}</TableCell>
                      <TableCell align="right" sx={{ color: r.points < 0 ? 'error.main' : 'success.main', fontWeight: 700 }}>{r.points > 0 ? `+${r.points}` : r.points}</TableCell>
                      <TableCell align="right">{r.balanceAfter}</TableCell>
                    </TableRow>
                  ))}
                  {history.rows.length === 0 && <TableRow><TableCell colSpan={4} align="center" sx={{ py: 3, color: 'text.secondary' }}>{t("No points yet.")}</TableCell></TableRow>}
                </TableBody>
              </Table>
            </DialogContent>
            <DialogActions><Button onClick={() => setHistory(null)}>{t("Close")}</Button></DialogActions>
          </>
        )}
      </Dialog>

      <Dialog open={Boolean(adjust)} onClose={() => setAdjust(null)} fullWidth maxWidth="xs">
        {adjust && (
          <Box component="form" onSubmit={saveAdjust}>
            <DialogTitle>{t("Adjust points: {0}", [adjust.customer.name])}</DialogTitle>
            <DialogContent>
              <Stack spacing={2} sx={{ mt: 0.5 }}>
                {error && <Alert severity="error">{error}</Alert>}
                <Typography variant="body2" color="text.secondary">{t("Current balance: {0} points. Use a minus sign to take points off.", [adjust.customer.points])}</Typography>
                <TextField autoFocus label={t("Points to add (or minus to take off)")} type="number" required value={adjust.points} slotProps={{ htmlInput: { step: 1 } }} onChange={(e) => setAdjust({ ...adjust, points: e.target.value })} />
                <TextField label={t("Reason")} required value={adjust.note} inputProps={{ maxLength: 200 }} onChange={(e) => setAdjust({ ...adjust, note: e.target.value })} />
              </Stack>
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setAdjust(null)}>{t("Cancel")}</Button>
              <Button type="submit" variant="contained" disabled={busy}>{t("Save")}</Button>
            </DialogActions>
          </Box>
        )}
      </Dialog>
    </Box>
  );
}
