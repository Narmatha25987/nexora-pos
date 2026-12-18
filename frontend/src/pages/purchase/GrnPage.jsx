import { useEffect, useState } from 'react';
import { Button, MenuItem, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { api } from '../../api.js';
import { t } from '../../i18n.js';
import { OutletSelect, Page, defaultOutlet, useLookups, when } from '../../components/stockKit.jsx';
import { DetailDialog, FormDialog, LinesEditor, LinesTable, SupplierSelect, blankLine, factorOf, toApi, useBuying } from '../../components/purchaseKit.jsx';

export default function GrnPage({ user, can = () => true }) {
  const { outlets, ingredients, fmt } = useLookups();
  const { suppliers } = useBuying();
  const [rows, setRows] = useState([]);
  const [open, setOpen] = useState([]);
  const [form, setForm] = useState(null);
  const [view, setView] = useState(null);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const load = () => {
    api('/api/purchase/grns').then(setRows).catch((e) => setError(e.message));
    api('/api/purchase/orders?status=APPROVED,PARTIAL').then(setOpen).catch(() => {});
  };
  useEffect(() => { load(); }, []);

  const pickOrder = (id) => {
    const o = open.find((x) => x.id === id);
    if (!o) { setForm({ ...form, orderId: '', lines: [blankLine()] }); return; }
    setForm({
      ...form, orderId: id, supplierId: o.supplierId, outletId: o.outletId,
      lines: o.lines.filter((l) => l.remaining > 0).map((l) => { const f = factorOf(ingredients.find((i) => i.id === l.ingredientId)); return { ingredientId: l.ingredientId, qty: Math.round((l.remaining / f) * 1000) / 1000, cost: Math.round(l.unitCost * f * 10000) / 10000, batchNo: '', expiryDate: '' }; }),
    });
  };
  const save = async (e) => {
    e.preventDefault();
    try {
      await api('/api/purchase/grns', { method: 'POST', body: JSON.stringify({ orderId: form.orderId || null, supplierId: form.supplierId, outletId: form.outletId, deliveryNo: form.deliveryNo, note: form.note, lines: toApi(form.lines, ingredients, { cost: true, batch: true }) }) });
      setForm(null); load();
    } catch (err) { setFormError(err.message); }
  };

  return (
    <Page title="Goods Received Notes (GRN)" subtitle="Receive delivered goods. Stock and average cost update automatically." error={error}
      actions={can('grn.create') && <Button variant="contained" startIcon={<AddIcon />} onClick={() => { setFormError(''); setForm({ orderId: '', supplierId: '', outletId: defaultOutlet(outlets, user), deliveryNo: '', note: '', lines: [blankLine()] }); }}>{t("Receive goods")}</Button>}>
      <TableContainer component={Paper} sx={{ flex: 1, minHeight: 240 }}>
        <Table stickyHeader size="small">
          <TableHead><TableRow>
            <TableCell>{t("Number")}</TableCell><TableCell>{t("Date")}</TableCell><TableCell>{t("Supplier")}</TableCell><TableCell>{t("Outlet")}</TableCell>
            <TableCell>{t("Order")}</TableCell><TableCell>{t("Delivery note")}</TableCell><TableCell align="right">{t("Total")}</TableCell><TableCell />
          </TableRow></TableHead>
          <TableBody>
            {rows.map((g) => (
              <TableRow key={g.id} hover>
                <TableCell><b>{g.number}</b></TableCell><TableCell>{when(g.createdAt)}</TableCell><TableCell>{g.supplier}</TableCell><TableCell>{g.outlet}</TableCell>
                <TableCell>{g.order || '-'}</TableCell><TableCell>{g.deliveryNo || '-'}</TableCell><TableCell align="right">{fmt(g.total)}</TableCell>
                <TableCell align="right"><Button onClick={() => setView(g)}>{t("Open")}</Button></TableCell>
              </TableRow>
            ))}
            {rows.length === 0 && <TableRow><TableCell colSpan={8} align="center" sx={{ py: 5, color: 'text.secondary' }}>{t("Nothing here yet.")}</TableCell></TableRow>}
          </TableBody>
        </Table>
      </TableContainer>

      <FormDialog open={Boolean(form)} onClose={() => setForm(null)} onSubmit={save} title={t("Receive goods")} error={formError} submitLabel="Save and add to stock">
        {form && <>
          <Stack direction="row" spacing={1.5} flexWrap="wrap" useFlexGap sx={{ mb: 2 }}>
            <TextField select size="small" label={t("Against order")} value={form.orderId} onChange={(e) => pickOrder(e.target.value)} sx={{ minWidth: 260 }}>
              <MenuItem value="">{t("No order (direct delivery)")}</MenuItem>
              {open.map((o) => <MenuItem key={o.id} value={o.id}>{o.number} - {o.supplier}</MenuItem>)}
            </TextField>
            <SupplierSelect suppliers={suppliers} value={form.supplierId} disabled={Boolean(form.orderId)} onChange={(v) => setForm({ ...form, supplierId: v })} />
            <OutletSelect outlets={outlets} label="Receive at" value={form.outletId} onChange={(v) => !form.orderId && setForm({ ...form, outletId: v })} />
            <TextField size="small" label={t("Delivery note")} value={form.deliveryNo} onChange={(e) => setForm({ ...form, deliveryNo: e.target.value })} />
          </Stack>
          <LinesEditor ingredients={ingredients} lines={form.lines} cost batch label="Received" onChange={(lines) => setForm({ ...form, lines })} />
        </>}
      </FormDialog>

      <DetailDialog open={Boolean(view)} onClose={() => setView(null)} title={view && `${view.number} - ${view.supplier}`}
        meta={view && [['Outlet', view.outlet], ['Order', view.order], ['Delivery note', view.deliveryNo], ['Received by', view.username], ['Total', fmt(view.total)], ['Note', view.note]]}>
        {view && <LinesTable lines={view.lines} fmt={fmt} cost />}
      </DetailDialog>
    </Page>
  );
}
