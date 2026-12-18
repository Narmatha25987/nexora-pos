import { useEffect, useState } from 'react';
import { Alert, Box, Button, MenuItem, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from '@mui/material';
import { api } from '../../api.js';
import { t } from '../../i18n.js';
import { IngredientPick, OutletSelect, Page, REASONS, defaultOutlet, qty, useLookups, when } from '../../components/stockKit.jsx';

const REASON_KEYS = ['OPENING', 'FOUND', 'LOST', 'CORRECTION', 'OTHER'];

export default function StockAdjustmentsPage({ user, can = () => true }) {
  const { outlets, ingredients } = useLookups();
  const canAdd = can('stock_adjustments.create');
  const [form, setForm] = useState({ outletId: '', ingredientId: '', mode: 'ADD', qty: '', reason: 'OPENING', note: '' });
  const [history, setHistory] = useState([]);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const load = () => api('/api/stock/movements?type=ADJUSTMENT&limit=100').then(setHistory).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);
  useEffect(() => { if (outlets.length && form.outletId === '') setForm((f) => ({ ...f, outletId: defaultOutlet(outlets, user) })); }, [outlets]);

  const submit = async (e) => {
    e.preventDefault();
    setError(''); setDone('');
    try {
      const row = await api('/api/stock/adjustments', { method: 'POST', body: JSON.stringify(form) });
      setDone(t("Saved: {0} {1} {2}", [row.qty > 0 ? '+' : '', qty(row.qty), row.unit]));
      setForm({ ...form, qty: '', note: '' });
      load();
    } catch (err) { setError(err.message); }
  };

  return (
    <Page title="Stock Adjustments" subtitle="Add opening stock or correct quantities. Every change is recorded." error={error}>
      {done && <Alert severity="success" onClose={() => setDone('')}>{done}</Alert>}
      {canAdd && (
        <Paper component="form" onSubmit={submit} sx={{ p: 2 }}>
          <Stack direction="row" spacing={1.5} flexWrap="wrap" useFlexGap alignItems="center">
            <OutletSelect outlets={outlets} value={form.outletId} onChange={(v) => setForm({ ...form, outletId: v })} />
            <IngredientPick ingredients={ingredients} value={form.ingredientId} onChange={(v) => setForm({ ...form, ingredientId: v })} />
            <TextField select size="small" label={t("Change")} value={form.mode} onChange={(e) => setForm({ ...form, mode: e.target.value })} sx={{ minWidth: 150 }}>
              <MenuItem value="ADD">{t("Add to stock")}</MenuItem><MenuItem value="REMOVE">{t("Take from stock")}</MenuItem><MenuItem value="SET">{t("Set stock to")}</MenuItem>
            </TextField>
            <TextField size="small" type="number" required label={t("Quantity")} value={form.qty} inputProps={{ min: 0, step: 'any' }} onChange={(e) => setForm({ ...form, qty: e.target.value })} sx={{ width: 130 }} />
            <TextField select size="small" label={t("Reason")} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} sx={{ minWidth: 160 }}>
              {REASON_KEYS.map((k) => <MenuItem key={k} value={k}>{t(REASONS[k])}</MenuItem>)}
            </TextField>
            <TextField size="small" label={t("Note")} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} sx={{ minWidth: 200, flex: 1 }} />
            <Button type="submit" variant="contained" disabled={!form.ingredientId || form.qty === ''}>{t("Save adjustment")}</Button>
          </Stack>
        </Paper>
      )}
      <Typography variant="subtitle2" color="text.secondary">{t("Recent adjustments")}</Typography>
      <TableContainer component={Paper} sx={{ flex: 1, minHeight: 200 }}>
        <Table stickyHeader size="small">
          <TableHead><TableRow>
            <TableCell>{t("Date")}</TableCell><TableCell>{t("Outlet")}</TableCell><TableCell>{t("Ingredient")}</TableCell>
            <TableCell align="right">{t("Change")}</TableCell><TableCell>{t("Reason")}</TableCell><TableCell>{t("Note")}</TableCell><TableCell>{t("By")}</TableCell>
          </TableRow></TableHead>
          <TableBody>
            {history.map((m) => (
              <TableRow key={m.id} hover>
                <TableCell>{when(m.createdAt)}</TableCell><TableCell>{m.outlet}</TableCell><TableCell>{m.ingredient}</TableCell>
                <TableCell align="right" sx={{ color: m.qty < 0 ? 'error.main' : 'success.main', fontWeight: 700 }}>{m.qty > 0 ? '+' : ''}{qty(m.qty)} {m.unit}</TableCell>
                <TableCell>{REASONS[m.reason] ? t(REASONS[m.reason]) : m.reason}</TableCell><TableCell>{m.note || '-'}</TableCell><TableCell>{m.username || '-'}</TableCell>
              </TableRow>
            ))}
            {history.length === 0 && <TableRow><TableCell colSpan={7} align="center" sx={{ py: 5, color: 'text.secondary' }}>{t("Nothing here yet.")}</TableCell></TableRow>}
          </TableBody>
        </Table>
      </TableContainer>
    </Page>
  );
}
