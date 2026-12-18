import { useEffect, useState } from 'react';
import { Button, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { api } from '../../api.js';
import { t } from '../../i18n.js';
import { OutletSelect, Page, day, defaultOutlet, useLookups, when } from '../../components/stockKit.jsx';
import { DetailDialog, DocChip, FormDialog, LinesEditor, LinesTable, SupplierSelect, blankLine, toApi, useBuying } from '../../components/purchaseKit.jsx';

export default function PurchaseOrdersPage({ user, can = () => true }) {
  const { outlets, ingredients, fmt } = useLookups();
  const { suppliers } = useBuying();
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState(null);
  const [view, setView] = useState(null);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const load = () => api('/api/purchase/orders').then(setRows).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const act = (url) => api(url, { method: 'POST' }).then((o) => { setView(o); load(); }).catch((e) => setError(e.message));
  const save = async (e) => {
    e.preventDefault();
    try {
      await api('/api/purchase/orders', { method: 'POST', body: JSON.stringify({ ...form, expectedDate: form.expectedDate || null, lines: toApi(form.lines, ingredients, { cost: true }) }) });
      setForm(null); load();
    } catch (err) { setFormError(err.message); }
  };

  return (
    <Page title="Purchase Orders" subtitle="Order ingredients from suppliers" error={error}
      actions={can('purchase_orders.create') && <Button variant="contained" startIcon={<AddIcon />} onClick={() => { setFormError(''); setForm({ supplierId: '', outletId: defaultOutlet(outlets, user), expectedDate: '', note: '', lines: [blankLine()] }); }}>{t("New order")}</Button>}>
      <TableContainer component={Paper} sx={{ flex: 1, minHeight: 240 }}>
        <Table stickyHeader size="small">
          <TableHead><TableRow>
            <TableCell>{t("Number")}</TableCell><TableCell>{t("Date")}</TableCell><TableCell>{t("Supplier")}</TableCell><TableCell>{t("Deliver to")}</TableCell>
            <TableCell>{t("Expected date")}</TableCell><TableCell align="right">{t("Total")}</TableCell><TableCell>{t("Status")}</TableCell><TableCell />
          </TableRow></TableHead>
          <TableBody>
            {rows.map((o) => (
              <TableRow key={o.id} hover>
                <TableCell><b>{o.number}</b></TableCell><TableCell>{when(o.createdAt)}</TableCell><TableCell>{o.supplier}</TableCell><TableCell>{o.outlet}</TableCell>
                <TableCell>{o.expectedDate ? day(o.expectedDate) : '-'}</TableCell><TableCell align="right">{fmt(o.total)}</TableCell><TableCell><DocChip status={o.status} /></TableCell>
                <TableCell align="right"><Button onClick={() => setView(o)}>{t("Open")}</Button></TableCell>
              </TableRow>
            ))}
            {rows.length === 0 && <TableRow><TableCell colSpan={8} align="center" sx={{ py: 5, color: 'text.secondary' }}>{t("Nothing here yet.")}</TableCell></TableRow>}
          </TableBody>
        </Table>
      </TableContainer>

      <FormDialog open={Boolean(form)} onClose={() => setForm(null)} onSubmit={save} title={t("New purchase order")} error={formError} submitLabel="Create order">
        {form && <>
          <Stack direction="row" spacing={1.5} flexWrap="wrap" useFlexGap sx={{ mb: 2 }}>
            <SupplierSelect suppliers={suppliers} value={form.supplierId} onChange={(v) => setForm({ ...form, supplierId: v })} />
            <OutletSelect outlets={outlets} label="Deliver to" value={form.outletId} onChange={(v) => setForm({ ...form, outletId: v })} />
            <TextField size="small" type="date" label={t("Expected date")} value={form.expectedDate} InputLabelProps={{ shrink: true }} onChange={(e) => setForm({ ...form, expectedDate: e.target.value })} />
            <TextField size="small" label={t("Note")} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} sx={{ flex: 1, minWidth: 180 }} />
          </Stack>
          <LinesEditor ingredients={ingredients} lines={form.lines} cost onChange={(lines) => setForm({ ...form, lines })} />
        </>}
      </FormDialog>

      <DetailDialog open={Boolean(view)} onClose={() => setView(null)} title={view && `${view.number} - ${view.supplier}`}
        meta={view && [['Deliver to', view.outlet], ['Expected date', view.expectedDate ? day(view.expectedDate) : ''], ['Request', view.request], ['Created by', view.username], ['Approved by', view.approvedBy], ['Total', fmt(view.total)], ['Note', view.note]]}
        actions={view && can('purchase_orders.approve') && <>
          {['DRAFT', 'APPROVED'].includes(view.status) && <Button color="error" onClick={() => window.confirm(t("Cancel this order?")) && act(`/api/purchase/orders/${view.id}/cancel`)}>{t("Cancel order")}</Button>}
          {view.status === 'DRAFT' && <Button variant="contained" onClick={() => act(`/api/purchase/orders/${view.id}/approve`)}>{t("Approve")}</Button>}
        </>}>
        {view && <><Stack direction="row" sx={{ mb: 1.5 }}><DocChip status={view.status} /></Stack><LinesTable lines={view.lines} fmt={fmt} cost received /></>}
      </DetailDialog>
    </Page>
  );
}
