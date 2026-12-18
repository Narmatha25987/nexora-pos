import { useEffect, useState } from 'react';
import { Button, MenuItem, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { api } from '../../api.js';
import { t } from '../../i18n.js';
import { OutletSelect, Page, defaultOutlet, useLookups, when } from '../../components/stockKit.jsx';
import { DetailDialog, FormDialog, LinesEditor, LinesTable, SupplierSelect, blankLine, factorOf, toApi, useBuying } from '../../components/purchaseKit.jsx';

export default function PurchaseReturnsPage({ user, can = () => true }) {
  const { outlets, ingredients, fmt } = useLookups();
  const { suppliers } = useBuying();
  const [rows, setRows] = useState([]);
  const [grns, setGrns] = useState([]);
  const [form, setForm] = useState(null);
  const [view, setView] = useState(null);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const load = () => { api('/api/purchase/returns').then(setRows).catch((e) => setError(e.message)); api('/api/purchase/grns').then(setGrns).catch(() => {}); };
  useEffect(() => { load(); }, []);

  const pickGrn = (id) => {
    const g = grns.find((x) => x.id === id);
    if (!g) { setForm({ ...form, grnId: '' }); return; }
    setForm({ ...form, grnId: id, supplierId: g.supplierId, outletId: g.outletId, lines: g.lines.map((l) => ({ ingredientId: l.ingredientId, qty: '', cost: '', batchNo: '', expiryDate: '' })) });
  };
  const save = async (e) => {
    e.preventDefault();
    try {
      await api('/api/purchase/returns', { method: 'POST', body: JSON.stringify({ grnId: form.grnId || null, supplierId: form.supplierId, outletId: form.outletId, reason: form.reason, note: form.note, lines: toApi(form.lines, ingredients) }) });
      setForm(null); load();
    } catch (err) { setFormError(err.message); }
  };

  return (
    <Page title="Purchase Returns" subtitle="Send goods back to the supplier. Stock is reduced straight away." error={error}
      actions={can('purchase_returns.create') && <Button variant="contained" startIcon={<AddIcon />} onClick={() => { setFormError(''); setForm({ grnId: '', supplierId: '', outletId: defaultOutlet(outlets, user), reason: '', note: '', lines: [blankLine()] }); }}>{t("New return")}</Button>}>
      <TableContainer component={Paper} sx={{ flex: 1, minHeight: 240 }}>
        <Table stickyHeader size="small">
          <TableHead><TableRow>
            <TableCell>{t("Number")}</TableCell><TableCell>{t("Date")}</TableCell><TableCell>{t("Supplier")}</TableCell><TableCell>{t("Outlet")}</TableCell>
            <TableCell>{t("GRN")}</TableCell><TableCell>{t("Reason")}</TableCell><TableCell align="right">{t("Credit value")}</TableCell><TableCell />
          </TableRow></TableHead>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.id} hover>
                <TableCell><b>{r.number}</b></TableCell><TableCell>{when(r.createdAt)}</TableCell><TableCell>{r.supplier}</TableCell><TableCell>{r.outlet}</TableCell>
                <TableCell>{r.grn || '-'}</TableCell><TableCell>{r.reason}</TableCell><TableCell align="right">{fmt(r.total)}</TableCell>
                <TableCell align="right"><Button onClick={() => setView(r)}>{t("Open")}</Button></TableCell>
              </TableRow>
            ))}
            {rows.length === 0 && <TableRow><TableCell colSpan={8} align="center" sx={{ py: 5, color: 'text.secondary' }}>{t("Nothing here yet.")}</TableCell></TableRow>}
          </TableBody>
        </Table>
      </TableContainer>

      <FormDialog open={Boolean(form)} onClose={() => setForm(null)} onSubmit={save} title={t("New purchase return")} error={formError} submitLabel="Return goods">
        {form && <>
          <Stack direction="row" spacing={1.5} flexWrap="wrap" useFlexGap sx={{ mb: 2 }}>
            <TextField select size="small" label={t("From delivery (optional)")} value={form.grnId} onChange={(e) => pickGrn(e.target.value)} sx={{ minWidth: 260 }}>
              <MenuItem value="">{t("Not linked")}</MenuItem>
              {grns.map((g) => <MenuItem key={g.id} value={g.id}>{g.number} - {g.supplier}</MenuItem>)}
            </TextField>
            <SupplierSelect suppliers={suppliers} value={form.supplierId} disabled={Boolean(form.grnId)} onChange={(v) => setForm({ ...form, supplierId: v })} />
            <OutletSelect outlets={outlets} value={form.outletId} onChange={(v) => !form.grnId && setForm({ ...form, outletId: v })} />
            <TextField size="small" required label={t("Reason")} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} sx={{ flex: 1, minWidth: 200 }} />
          </Stack>
          <LinesEditor ingredients={ingredients} lines={form.lines} label="Return quantity" onChange={(lines) => setForm({ ...form, lines })} />
        </>}
      </FormDialog>

      <DetailDialog open={Boolean(view)} onClose={() => setView(null)} title={view && `${view.number} - ${view.supplier}`} meta={view && [['Outlet', view.outlet], ['GRN', view.grn], ['Reason', view.reason], ['By', view.username], ['Credit value', fmt(view.total)]]}>
        {view && <LinesTable lines={view.lines} fmt={fmt} cost />}
      </DetailDialog>
    </Page>
  );
}
