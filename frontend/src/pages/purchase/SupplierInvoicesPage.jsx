import { useEffect, useState } from 'react';
import { Button, Chip, MenuItem, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { api } from '../../api.js';
import { t } from '../../i18n.js';
import { Kpi, Page, day, useLookups } from '../../components/stockKit.jsx';
import { DocChip, FormDialog, SupplierSelect, useBuying } from '../../components/purchaseKit.jsx';

export default function SupplierInvoicesPage({ can = () => true }) {
  const { fmt } = useLookups();
  const { suppliers } = useBuying();
  const [data, setData] = useState({ invoices: [], totals: { outstanding: 0, overdue: 0, count: 0 } });
  const [grns, setGrns] = useState([]);
  const [form, setForm] = useState(null);
  const [pay, setPay] = useState(null);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const load = () => { api('/api/purchase/invoices').then(setData).catch((e) => setError(e.message)); api('/api/purchase/grns').then(setGrns).catch(() => {}); };
  useEffect(() => { load(); }, []);

  const pickGrn = (id) => { const g = grns.find((x) => x.id === id); setForm({ ...form, grnId: id, ...(g ? { supplierId: g.supplierId, amount: g.total } : {}) }); };
  const save = async (e) => {
    e.preventDefault();
    try { await api('/api/purchase/invoices', { method: 'POST', body: JSON.stringify({ ...form, grnId: form.grnId || null, dueDate: form.dueDate || null }) }); setForm(null); load(); } catch (err) { setFormError(err.message); }
  };
  const doPay = async (e) => {
    e.preventDefault();
    try { await api(`/api/purchase/invoices/${pay.id}/pay`, { method: 'POST', body: JSON.stringify({ amount: pay.amount, method: pay.method }) }); setPay(null); load(); } catch (err) { setFormError(err.message); }
  };
  const today = new Date().toISOString().slice(0, 10);

  return (
    <Page title="Supplier Invoices" subtitle="Match supplier bills to goods received, and record payments" error={error}
      actions={can('supplier_invoices.create') && <Button variant="contained" startIcon={<AddIcon />} onClick={() => { setFormError(''); setForm({ supplierId: '', grnId: '', invoiceNo: '', invoiceDate: today, dueDate: '', amount: '', note: '' }); }}>{t("Add invoice")}</Button>}>
      <Stack direction="row" spacing={1.5} flexWrap="wrap" useFlexGap>
        <Kpi label="Outstanding" value={fmt(data.totals.outstanding)} color="warning.main" />
        <Kpi label="Overdue" value={fmt(data.totals.overdue)} color="error.main" />
        <Kpi label="Invoices" value={data.totals.count} />
      </Stack>
      <TableContainer component={Paper} sx={{ flex: 1, minHeight: 240 }}>
        <Table stickyHeader size="small">
          <TableHead><TableRow>
            <TableCell>{t("Invoice no.")}</TableCell><TableCell>{t("Supplier")}</TableCell><TableCell>{t("GRN")}</TableCell><TableCell>{t("Invoice date")}</TableCell><TableCell>{t("Due date")}</TableCell>
            <TableCell align="right">{t("Amount")}</TableCell><TableCell align="right">{t("Balance")}</TableCell><TableCell>{t("Status")}</TableCell><TableCell />
          </TableRow></TableHead>
          <TableBody>
            {data.invoices.map((v) => (
              <TableRow key={v.id} hover>
                <TableCell><b>{v.invoiceNo}</b></TableCell><TableCell>{v.supplier}</TableCell><TableCell>{v.grn || '-'}</TableCell><TableCell>{day(v.invoiceDate)}</TableCell>
                <TableCell>{day(v.dueDate)} {v.overdue && <Chip size="small" color="error" label={t("Overdue")} />}</TableCell>
                <TableCell align="right">{fmt(v.amount)}</TableCell><TableCell align="right"><b>{fmt(v.balance)}</b></TableCell><TableCell><DocChip status={v.status} /></TableCell>
                <TableCell align="right">{v.balance > 0 && can('supplier_invoices.pay') && <Button onClick={() => { setFormError(''); setPay({ id: v.id, no: v.invoiceNo, amount: v.balance, method: 'cash' }); }}>{t("Pay")}</Button>}</TableCell>
              </TableRow>
            ))}
            {data.invoices.length === 0 && <TableRow><TableCell colSpan={9} align="center" sx={{ py: 5, color: 'text.secondary' }}>{t("Nothing here yet.")}</TableCell></TableRow>}
          </TableBody>
        </Table>
      </TableContainer>

      <FormDialog open={Boolean(form)} onClose={() => setForm(null)} onSubmit={save} title={t("New supplier invoice")} error={formError} submitLabel="Save invoice" maxWidth="sm">
        {form && <Stack spacing={1.75}>
          <TextField select size="small" label={t("Goods received (optional)")} value={form.grnId} onChange={(e) => pickGrn(e.target.value)}>
            <MenuItem value="">{t("Not linked")}</MenuItem>
            {grns.map((g) => <MenuItem key={g.id} value={g.id}>{g.number} - {g.supplier} - {fmt(g.total)}</MenuItem>)}
          </TextField>
          <SupplierSelect suppliers={suppliers} value={form.supplierId} disabled={Boolean(form.grnId)} onChange={(v) => setForm({ ...form, supplierId: v })} />
          <TextField size="small" required label={t("Invoice no.")} value={form.invoiceNo} onChange={(e) => setForm({ ...form, invoiceNo: e.target.value })} />
          <Stack direction="row" spacing={1.5}>
            <TextField size="small" required type="date" label={t("Invoice date")} value={form.invoiceDate} InputLabelProps={{ shrink: true }} onChange={(e) => setForm({ ...form, invoiceDate: e.target.value })} fullWidth />
            <TextField size="small" type="date" label={t("Due date")} helperText={t("Left empty: invoice date plus the supplier's payment terms")} value={form.dueDate} InputLabelProps={{ shrink: true }} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} fullWidth />
          </Stack>
          <TextField size="small" required type="number" label={t("Amount")} value={form.amount} inputProps={{ min: 0, step: 'any' }} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
        </Stack>}
      </FormDialog>

      <FormDialog open={Boolean(pay)} onClose={() => setPay(null)} onSubmit={doPay} title={pay && `${t("Pay invoice")} ${pay.no}`} error={formError} submitLabel="Record payment" maxWidth="xs">
        {pay && <Stack spacing={1.75}>
          <TextField size="small" required type="number" label={t("Amount")} value={pay.amount} inputProps={{ min: 0, step: 'any' }} onChange={(e) => setPay({ ...pay, amount: e.target.value })} />
          <TextField select size="small" label={t("Method")} value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value })}>
            <MenuItem value="cash">{t("Cash")}</MenuItem><MenuItem value="card">{t("Card")}</MenuItem><MenuItem value="bank">{t("Bank transfer")}</MenuItem>
          </TextField>
        </Stack>}
      </FormDialog>
    </Page>
  );
}
