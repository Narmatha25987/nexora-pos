import { useEffect, useState } from 'react';
import { Button, MenuItem, Paper, Stack, Tab, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tabs, TextField } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { api } from '../../api.js';
import { t } from '../../i18n.js';
import { OutletSelect, Page, qty as fmtQty, useLookups, when } from '../../components/stockKit.jsx';
import { FormDialog } from '../../components/purchaseKit.jsx';
import { KChip, ProductLines, blankProductLine, productLinesBody, useProducts } from '../../components/kitchenKit.jsx';

export default function DistributionPage({ can = () => true }) {
  const { outlets } = useLookups();
  const products = useProducts();
  const canSend = can('distribution.create');
  const [tab, setTab] = useState(0);
  const [rows, setRows] = useState([]);
  const [stock, setStock] = useState({ outlets: [], rows: [] });
  const [open, setOpen] = useState([]);
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const load = () => {
    api('/api/kitchen/distributions').then(setRows).catch((e) => setError(e.message));
    api('/api/kitchen/finished-stock').then(setStock).catch(() => {});
    api('/api/kitchen/requirements?status=OPEN,PARTIAL').then(setOpen).catch(() => {});
  };
  useEffect(() => { load(); }, []);
  const kitchen = outlets.find((o) => o.isMain)?.id ?? '';
  const pickReq = (id) => {
    const r = open.find((x) => x.id === id);
    setForm(r ? { ...form, requirementId: id, toOutletId: r.outletId, lines: r.lines.filter((l) => l.remaining > 0).map((l) => ({ productId: l.productId, qty: l.remaining })) } : { ...form, requirementId: '' });
  };
  const send = async (e) => {
    e.preventDefault();
    try { await api('/api/kitchen/distributions', { method: 'POST', body: JSON.stringify({ fromOutletId: kitchen, toOutletId: form.toOutletId, requirementId: form.requirementId || null, note: form.note, lines: productLinesBody(form.lines) }) }); setForm(null); load(); } catch (err) { setFormError(err.message); }
  };
  const receive = (d) => api(`/api/kitchen/distributions/${d.id}/receive`, { method: 'POST' }).then(load).catch((e) => setError(e.message));

  return (
    <Page title="Distribution to Outlets" subtitle="Send finished goods from the kitchen to the outlets. The outlet confirms when it arrives." error={error}
      actions={canSend && <Button variant="contained" startIcon={<AddIcon />} onClick={() => { setFormError(''); setForm({ toOutletId: '', requirementId: '', note: '', lines: [blankProductLine()] }); }}>{t("New delivery")}</Button>}>
      <Tabs value={tab} onChange={(_, v) => setTab(v)}><Tab label={t("Deliveries")} /><Tab label={t("Finished stock")} /></Tabs>
      {tab === 0 ? (
        <TableContainer component={Paper} sx={{ flex: 1, minHeight: 240 }}>
          <Table stickyHeader size="small">
            <TableHead><TableRow><TableCell>{t("Number")}</TableCell><TableCell>{t("Date")}</TableCell><TableCell>{t("From")}</TableCell><TableCell>{t("To")}</TableCell><TableCell>{t("Items")}</TableCell><TableCell>{t("Requirement")}</TableCell><TableCell>{t("Status")}</TableCell><TableCell /></TableRow></TableHead>
            <TableBody>
              {rows.map((d) => (
                <TableRow key={d.id} hover>
                  <TableCell><b>{d.number}</b></TableCell><TableCell>{when(d.createdAt)}</TableCell><TableCell>{d.from}</TableCell><TableCell>{d.to}</TableCell>
                  <TableCell>{d.lines.map((l) => `${l.product} ${fmtQty(l.qty)}`).join(', ')}</TableCell><TableCell>{d.requirement || '-'}</TableCell><TableCell><KChip status={d.status} /></TableCell>
                  <TableCell align="right">{d.status === 'DISPATCHED' && canSend && <Button onClick={() => receive(d)}>{t("Confirm received")}</Button>}</TableCell>
                </TableRow>
              ))}
              {rows.length === 0 && <TableRow><TableCell colSpan={8} align="center" sx={{ py: 5, color: 'text.secondary' }}>{t("Nothing here yet.")}</TableCell></TableRow>}
            </TableBody>
          </Table>
        </TableContainer>
      ) : (
        <TableContainer component={Paper} sx={{ flex: 1, minHeight: 240 }}>
          <Table stickyHeader size="small">
            <TableHead><TableRow><TableCell>{t("Product")}</TableCell>{stock.outlets.map((o) => <TableCell key={o.id} align="right">{o.name}</TableCell>)}<TableCell align="right">{t("Total")}</TableCell></TableRow></TableHead>
            <TableBody>
              {stock.rows.map((r) => <TableRow key={r.productId} hover><TableCell>{r.product}</TableCell>{stock.outlets.map((o) => <TableCell key={o.id} align="right">{fmtQty(r.perOutlet[o.id] ?? 0)}</TableCell>)}<TableCell align="right"><b>{fmtQty(r.total)}</b></TableCell></TableRow>)}
              {stock.rows.length === 0 && <TableRow><TableCell colSpan={stock.outlets.length + 2} align="center" sx={{ py: 5, color: 'text.secondary' }}>{t("No finished goods yet. They appear after a batch passes its quality check.")}</TableCell></TableRow>}
            </TableBody>
          </Table>
        </TableContainer>
      )}
      <FormDialog open={Boolean(form)} onClose={() => setForm(null)} onSubmit={send} title={t("New delivery")} error={formError} submitLabel="Send delivery">
        {form && <>
          <Stack direction="row" spacing={1.5} flexWrap="wrap" useFlexGap sx={{ mb: 2 }}>
            <TextField select size="small" label={t("For requirement (optional)")} value={form.requirementId} onChange={(e) => pickReq(e.target.value)} sx={{ minWidth: 260 }}>
              <MenuItem value="">{t("No requirement")}</MenuItem>{open.map((r) => <MenuItem key={r.id} value={r.id}>{r.number} - {r.outlet}</MenuItem>)}
            </TextField>
            <OutletSelect outlets={outlets.filter((o) => o.id !== kitchen)} label="Deliver to" value={form.toOutletId} onChange={(v) => !form.requirementId && setForm({ ...form, toOutletId: v })} />
            <TextField size="small" label={t("Note")} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} sx={{ flex: 1, minWidth: 160 }} />
          </Stack>
          <ProductLines products={products} lines={form.lines} onChange={(lines) => setForm({ ...form, lines })} />
        </>}
      </FormDialog>
    </Page>
  );
}
