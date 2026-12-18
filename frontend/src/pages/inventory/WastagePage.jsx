import { useEffect, useState } from 'react';
import { Alert, Button, Chip, MenuItem, Paper, Stack, Tab, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tabs, TextField } from '@mui/material';
import { api } from '../../api.js';
import { t } from '../../i18n.js';
import { IngredientPick, OutletSelect, Page, REASONS, day, defaultOutlet, qty, useLookups, when } from '../../components/stockKit.jsx';

const WASTE_REASONS = ['EXPIRED', 'SPOILED', 'DAMAGED', 'SPILLED', 'STAFF_MEAL', 'OTHER'];

export default function WastagePage({ user, can = () => true }) {
  const { outlets, ingredients, fmt } = useLookups();
  const canAdd = can('wastage.create');
  const [tab, setTab] = useState(0);
  const [form, setForm] = useState({ outletId: '', ingredientId: '', qty: '', reason: 'SPOILED', note: '' });
  const [rows, setRows] = useState([]);
  const [expiry, setExpiry] = useState([]);
  const [days, setDays] = useState(14);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const load = () => api('/api/stock/movements?type=WASTAGE&limit=100').then(setRows).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);
  useEffect(() => { api(`/api/stock/expiry?days=${days}`).then(setExpiry).catch((e) => setError(e.message)); }, [days]);
  useEffect(() => { if (outlets.length && form.outletId === '') setForm((f) => ({ ...f, outletId: defaultOutlet(outlets, user) })); }, [outlets]);

  const submit = async (e) => {
    e.preventDefault();
    setError(''); setDone('');
    try {
      const row = await api('/api/stock/wastage', { method: 'POST', body: JSON.stringify(form) });
      setDone(t("Wastage recorded: {0} {1} of {2}", [qty(-row.qty), row.unit, row.ingredient]));
      setForm({ ...form, qty: '', note: '' });
      load();
    } catch (err) { setError(err.message); }
  };
  const costOf = (m) => fmt(Math.abs(m.qty) * (m.unitCost || 0));

  return (
    <Page title="Wastage & Expiry Management" subtitle="Record what was thrown away, and watch batches that are close to expiry" error={error}>
      {done && <Alert severity="success" onClose={() => setDone('')}>{done}</Alert>}
      {canAdd && (
        <Paper component="form" onSubmit={submit} sx={{ p: 2 }}>
          <Stack direction="row" spacing={1.5} flexWrap="wrap" useFlexGap alignItems="center">
            <OutletSelect outlets={outlets} value={form.outletId} onChange={(v) => setForm({ ...form, outletId: v })} />
            <IngredientPick ingredients={ingredients} value={form.ingredientId} onChange={(v) => setForm({ ...form, ingredientId: v })} />
            <TextField size="small" type="number" required label={t("Quantity")} value={form.qty} inputProps={{ min: 0, step: 'any' }} onChange={(e) => setForm({ ...form, qty: e.target.value })} sx={{ width: 130 }} />
            <TextField select size="small" label={t("Reason")} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} sx={{ minWidth: 160 }}>
              {WASTE_REASONS.map((k) => <MenuItem key={k} value={k}>{t(REASONS[k])}</MenuItem>)}
            </TextField>
            <TextField size="small" label={t("Note")} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} sx={{ minWidth: 180, flex: 1 }} />
            <Button type="submit" variant="contained" color="error" disabled={!form.ingredientId || form.qty === ''}>{t("Record wastage")}</Button>
          </Stack>
        </Paper>
      )}
      <Tabs value={tab} onChange={(_, v) => setTab(v)}>
        <Tab label={t("Wastage log")} /><Tab label={t("Expiring batches")} />
      </Tabs>
      {tab === 0 ? (
        <TableContainer component={Paper} sx={{ flex: 1, minHeight: 200 }}>
          <Table stickyHeader size="small">
            <TableHead><TableRow>
              <TableCell>{t("Date")}</TableCell><TableCell>{t("Outlet")}</TableCell><TableCell>{t("Ingredient")}</TableCell>
              <TableCell align="right">{t("Quantity")}</TableCell><TableCell align="right">{t("Cost")}</TableCell><TableCell>{t("Reason")}</TableCell><TableCell>{t("By")}</TableCell>
            </TableRow></TableHead>
            <TableBody>
              {rows.map((m) => (
                <TableRow key={m.id} hover>
                  <TableCell>{when(m.createdAt)}</TableCell><TableCell>{m.outlet}</TableCell><TableCell>{m.ingredient}</TableCell>
                  <TableCell align="right">{qty(-m.qty)} {m.unit}</TableCell><TableCell align="right">{costOf(m)}</TableCell>
                  <TableCell>{REASONS[m.reason] ? t(REASONS[m.reason]) : m.reason}{m.note ? ` - ${m.note}` : ''}</TableCell><TableCell>{m.username || '-'}</TableCell>
                </TableRow>
              ))}
              {rows.length === 0 && <TableRow><TableCell colSpan={7} align="center" sx={{ py: 5, color: 'text.secondary' }}>{t("Nothing here yet.")}</TableCell></TableRow>}
            </TableBody>
          </Table>
        </TableContainer>
      ) : (
        <>
          <TextField select size="small" label={t("Expiring within")} value={days} onChange={(e) => setDays(e.target.value)} sx={{ width: 190, bgcolor: 'background.paper' }}>
            {[3, 7, 14, 30, 90].map((d) => <MenuItem key={d} value={d}>{t("{0} days", [d])}</MenuItem>)}
          </TextField>
          <TableContainer component={Paper} sx={{ flex: 1, minHeight: 200 }}>
            <Table stickyHeader size="small">
              <TableHead><TableRow>
                <TableCell>{t("Ingredient")}</TableCell><TableCell>{t("Outlet")}</TableCell><TableCell>{t("Batch")}</TableCell>
                <TableCell align="right">{t("Received")}</TableCell><TableCell>{t("Expiry date")}</TableCell>
              </TableRow></TableHead>
              <TableBody>
                {expiry.map((m) => (
                  <TableRow key={m.id} hover>
                    <TableCell>{m.ingredient}</TableCell><TableCell>{m.outlet}</TableCell><TableCell>{m.batchNo || '-'}</TableCell>
                    <TableCell align="right">{qty(m.qty)} {m.unit}</TableCell>
                    <TableCell>{day(m.expiryDate)} {m.expired && <Chip size="small" color="error" label={t("Expired")} />}</TableCell>
                  </TableRow>
                ))}
                {expiry.length === 0 && <TableRow><TableCell colSpan={5} align="center" sx={{ py: 5, color: 'text.secondary' }}>{t("No batches are close to expiry. Batches and expiry dates come in with Goods Received Notes.")}</TableCell></TableRow>}
              </TableBody>
            </Table>
          </TableContainer>
        </>
      )}
    </Page>
  );
}
