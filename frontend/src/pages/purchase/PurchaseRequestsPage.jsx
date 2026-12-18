import { useEffect, useState } from 'react';
import { Button, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { api } from '../../api.js';
import { t } from '../../i18n.js';
import { OutletSelect, Page, day, defaultOutlet, useLookups, when } from '../../components/stockKit.jsx';
import { DetailDialog, DocChip, FormDialog, LinesEditor, LinesTable, SupplierSelect, blankLine, toApi, toEditor, useBuying, factorOf } from '../../components/purchaseKit.jsx';

export default function PurchaseRequestsPage({ user, can = () => true }) {
  const { outlets, ingredients } = useLookups();
  const { suppliers } = useBuying();
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState(null);
  const [order, setOrder] = useState(null);
  const [view, setView] = useState(null);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const load = () => api('/api/purchase/requests').then(setRows).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const post = (url) => api(url, { method: 'POST' }).then(() => { setView(null); load(); }).catch((e) => setError(e.message));
  const save = async (e) => {
    e.preventDefault();
    try {
      await api('/api/purchase/requests', { method: 'POST', body: JSON.stringify({ outletId: form.outletId, neededBy: form.neededBy || null, note: form.note, lines: toApi(form.lines, ingredients) }) });
      setForm(null); load();
    } catch (err) { setFormError(err.message); }
  };
  const makeOrder = (r) => {
    setView(null); setFormError('');
    setOrder({ requestId: r.id, supplierId: '', outletId: r.outletId, expectedDate: '', note: '', lines: r.lines.map((l) => toEditor(l, ingredients)) });
  };
  const saveOrder = async (e) => {
    e.preventDefault();
    try {
      await api('/api/purchase/orders', { method: 'POST', body: JSON.stringify({ ...order, expectedDate: order.expectedDate || null, lines: toApi(order.lines, ingredients, { cost: true }) }) });
      setOrder(null); load();
    } catch (err) { setFormError(err.message); }
  };

  return (
    <Page title="Purchase Requests" subtitle="Outlets and kitchens ask for materials. A manager approves, then it becomes an order." error={error}
      actions={can('purchase_requests.create') && <Button variant="contained" startIcon={<AddIcon />} onClick={() => { setFormError(''); setForm({ outletId: defaultOutlet(outlets, user), neededBy: '', note: '', lines: [blankLine()] }); }}>{t("New request")}</Button>}>
      <TableContainer component={Paper} sx={{ flex: 1, minHeight: 240 }}>
        <Table stickyHeader size="small">
          <TableHead><TableRow>
            <TableCell>{t("Number")}</TableCell><TableCell>{t("Date")}</TableCell><TableCell>{t("Outlet")}</TableCell><TableCell>{t("Needed by")}</TableCell>
            <TableCell>{t("Items")}</TableCell><TableCell>{t("By")}</TableCell><TableCell>{t("Status")}</TableCell><TableCell />
          </TableRow></TableHead>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.id} hover>
                <TableCell><b>{r.number}</b></TableCell><TableCell>{when(r.createdAt)}</TableCell><TableCell>{r.outlet}</TableCell><TableCell>{r.neededBy ? day(r.neededBy) : '-'}</TableCell>
                <TableCell>{r.lines.length}</TableCell><TableCell>{r.username || '-'}</TableCell><TableCell><DocChip status={r.status} /></TableCell>
                <TableCell align="right"><Button onClick={() => setView(r)}>{t("Open")}</Button></TableCell>
              </TableRow>
            ))}
            {rows.length === 0 && <TableRow><TableCell colSpan={8} align="center" sx={{ py: 5, color: 'text.secondary' }}>{t("Nothing here yet.")}</TableCell></TableRow>}
          </TableBody>
        </Table>
      </TableContainer>

      <FormDialog open={Boolean(form)} onClose={() => setForm(null)} onSubmit={save} title={t("New purchase request")} error={formError} submitLabel="Send request">
        {form && <>
          <Stack direction="row" spacing={1.5} flexWrap="wrap" useFlexGap sx={{ mb: 2 }}>
            <OutletSelect outlets={outlets} value={form.outletId} onChange={(v) => setForm({ ...form, outletId: v })} />
            <TextField size="small" type="date" label={t("Needed by")} value={form.neededBy} InputLabelProps={{ shrink: true }} onChange={(e) => setForm({ ...form, neededBy: e.target.value })} />
            <TextField size="small" label={t("Note")} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} sx={{ flex: 1, minWidth: 200 }} />
          </Stack>
          <LinesEditor ingredients={ingredients} lines={form.lines} onChange={(lines) => setForm({ ...form, lines })} />
        </>}
      </FormDialog>

      <FormDialog open={Boolean(order)} onClose={() => setOrder(null)} onSubmit={saveOrder} title={t("Create purchase order")} error={formError} submitLabel="Create order">
        {order && <>
          <Stack direction="row" spacing={1.5} flexWrap="wrap" useFlexGap sx={{ mb: 2 }}>
            <SupplierSelect suppliers={suppliers} value={order.supplierId} onChange={(v) => setOrder({ ...order, supplierId: v })} />
            <TextField size="small" type="date" label={t("Expected date")} value={order.expectedDate} InputLabelProps={{ shrink: true }} onChange={(e) => setOrder({ ...order, expectedDate: e.target.value })} />
          </Stack>
          <LinesEditor ingredients={ingredients} lines={order.lines} cost onChange={(lines) => setOrder({ ...order, lines })} />
        </>}
      </FormDialog>

      <DetailDialog open={Boolean(view)} onClose={() => setView(null)} title={view?.number} meta={view && [['Outlet', view.outlet], ['Status', t(view.status === 'PENDING' ? 'Pending' : view.status === 'APPROVED' ? 'Approved' : view.status === 'REJECTED' ? 'Rejected' : 'Ordered')], ['Needed by', view.neededBy ? day(view.neededBy) : ''], ['Requested by', view.username], ['Decided by', view.decidedBy], ['Note', view.note]]}
        actions={view && <>
          {view.status === 'PENDING' && can('purchase_requests.approve') && <><Button color="error" onClick={() => post(`/api/purchase/requests/${view.id}/reject`)}>{t("Reject")}</Button><Button variant="contained" onClick={() => post(`/api/purchase/requests/${view.id}/approve`)}>{t("Approve")}</Button></>}
          {view.status === 'APPROVED' && can('purchase_orders.create') && <Button variant="contained" onClick={() => makeOrder(view)}>{t("Create purchase order")}</Button>}
        </>}>
        {view && <LinesTable lines={view.lines} />}
      </DetailDialog>
    </Page>
  );
}
