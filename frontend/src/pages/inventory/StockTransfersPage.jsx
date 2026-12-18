import { useEffect, useState } from 'react';
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/DeleteOutline';
import { api } from '../../api.js';
import { t } from '../../i18n.js';
import { IngredientPick, OutletSelect, Page, defaultOutlet, qty, useLookups, when } from '../../components/stockKit.jsx';

const BLANK = { ingredientId: '', qty: '' };

export default function StockTransfersPage({ user, can = () => true }) {
  const { outlets, ingredients } = useLookups();
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const load = () => api('/api/stock/transfers').then(setRows).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const open = () => {
    const from = defaultOutlet(outlets, user);
    setFormError('');
    setForm({ fromOutletId: from, toOutletId: outlets.find((o) => o.id !== from)?.id ?? '', note: '', lines: [{ ...BLANK }] });
  };
  const setLine = (i, patch) => setForm({ ...form, lines: form.lines.map((l, n) => (n === i ? { ...l, ...patch } : l)) });
  const send = async (e) => {
    e.preventDefault();
    try {
      await api('/api/stock/transfers', { method: 'POST', body: JSON.stringify({ ...form, lines: form.lines.filter((l) => l.ingredientId && l.qty !== '') }) });
      setForm(null);
      load();
    } catch (err) { setFormError(err.message); }
  };

  return (
    <Page title="Stock Transfers" subtitle="Move stock from one outlet to another. Both outlets are updated together." error={error}
      actions={can('stock_transfers.create') && <Button variant="contained" startIcon={<AddIcon />} disabled={outlets.length < 2} onClick={open}>{t("New transfer")}</Button>}>
      {outlets.length < 2 && <Alert severity="info">{t("You need at least two outlets to transfer stock. Add another under Masters > Outlet Management.")}</Alert>}
      <TableContainer component={Paper} sx={{ flex: 1, minHeight: 240 }}>
        <Table stickyHeader size="small">
          <TableHead><TableRow>
            <TableCell>{t("Number")}</TableCell><TableCell>{t("Date")}</TableCell><TableCell>{t("From")}</TableCell><TableCell>{t("To")}</TableCell>
            <TableCell>{t("Items")}</TableCell><TableCell>{t("By")}</TableCell>
          </TableRow></TableHead>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.id} hover>
                <TableCell><b>{r.number}</b></TableCell><TableCell>{when(r.createdAt)}</TableCell><TableCell>{r.from}</TableCell><TableCell>{r.to}</TableCell>
                <TableCell>{r.lines.map((l) => `${l.ingredient} ${qty(l.qty)} ${l.unit}`).join(', ')}</TableCell><TableCell>{r.username || '-'}</TableCell>
              </TableRow>
            ))}
            {rows.length === 0 && <TableRow><TableCell colSpan={6} align="center" sx={{ py: 5, color: 'text.secondary' }}>{t("Nothing here yet.")}</TableCell></TableRow>}
          </TableBody>
        </Table>
      </TableContainer>
      <Dialog open={Boolean(form)} onClose={() => setForm(null)} fullWidth maxWidth="md">
        {form && (
          <Box component="form" onSubmit={send}>
            <DialogTitle>{t("New transfer")}</DialogTitle>
            <DialogContent>
              {formError && <Alert severity="error" sx={{ mb: 1 }}>{formError}</Alert>}
              <Stack direction="row" spacing={1.5} sx={{ pt: 1, mb: 2 }} flexWrap="wrap" useFlexGap>
                <OutletSelect outlets={outlets} label="From outlet" value={form.fromOutletId} onChange={(v) => setForm({ ...form, fromOutletId: v })} />
                <OutletSelect outlets={outlets} label="To outlet" value={form.toOutletId} onChange={(v) => setForm({ ...form, toOutletId: v })} />
                <TextField size="small" label={t("Note")} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} sx={{ flex: 1, minWidth: 200 }} />
              </Stack>
              {form.lines.map((l, i) => (
                <Stack key={i} direction="row" spacing={1.5} alignItems="center" sx={{ mb: 1.5 }}>
                  <IngredientPick size="small" ingredients={ingredients} value={l.ingredientId} onChange={(v) => setLine(i, { ingredientId: v })} />
                  <TextField size="small" type="number" label={t("Quantity")} value={l.qty} inputProps={{ min: 0, step: 'any' }} onChange={(e) => setLine(i, { qty: e.target.value })} sx={{ width: 140 }} />
                  <IconButton aria-label={t("Remove")} disabled={form.lines.length === 1} onClick={() => setForm({ ...form, lines: form.lines.filter((_, n) => n !== i) })}><DeleteIcon /></IconButton>
                </Stack>
              ))}
              <Button startIcon={<AddIcon />} onClick={() => setForm({ ...form, lines: [...form.lines, { ...BLANK }] })}>{t("Add ingredient")}</Button>
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setForm(null)}>{t("Cancel")}</Button>
              <Button type="submit" variant="contained">{t("Transfer stock")}</Button>
            </DialogActions>
          </Box>
        )}
      </Dialog>
    </Page>
  );
}
