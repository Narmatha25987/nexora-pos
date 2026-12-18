import { useEffect, useState } from 'react';
import { Button, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { api } from '../../api.js';
import { t } from '../../i18n.js';
import { OutletSelect, Page, day, defaultOutlet, qty as fmtQty, useLookups } from '../../components/stockKit.jsx';
import { DetailDialog, FormDialog } from '../../components/purchaseKit.jsx';
import { KChip, ProductLines, blankProductLine, productLinesBody, useProducts } from '../../components/kitchenKit.jsx';

export default function OutletRequirementsPage({ user, can = () => true }) {
  const { outlets } = useLookups();
  const products = useProducts();
  const [rows, setRows] = useState([]);
  const [plan, setPlan] = useState([]);
  const [form, setForm] = useState(null);
  const [view, setView] = useState(null);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const load = () => { api('/api/kitchen/requirements').then(setRows).catch((e) => setError(e.message)); api('/api/kitchen/plan').then(setPlan).catch(() => {}); };
  useEffect(() => { load(); }, []);
  const save = async (e) => {
    e.preventDefault();
    try { await api('/api/kitchen/requirements', { method: 'POST', body: JSON.stringify({ ...form, lines: productLinesBody(form.lines) }) }); setForm(null); load(); } catch (err) { setFormError(err.message); }
  };
  const cancel = (r) => window.confirm(t("Cancel this requirement?")) && api(`/api/kitchen/requirements/${r.id}/cancel`, { method: 'POST' }).then(() => { setView(null); load(); }).catch((e) => setError(e.message));

  return (
    <Page title="Outlet Requirements & Planning" subtitle="What each outlet needs from the kitchen, and what the kitchen still has to make" error={error}
      actions={can('outlet_requirements.create') && <Button variant="contained" startIcon={<AddIcon />} onClick={() => { setFormError(''); setForm({ outletId: defaultOutlet(outlets, user), requiredDate: new Date().toISOString().slice(0, 10), note: '', lines: [blankProductLine()] }); }}>{t("New requirement")}</Button>}>
      <Typography variant="subtitle2" color="text.secondary">{t("Production plan")}</Typography>
      <TableContainer component={Paper} sx={{ maxHeight: 240 }}>
        <Table stickyHeader size="small">
          <TableHead><TableRow><TableCell>{t("Product")}</TableCell><TableCell align="right">{t("Required")}</TableCell><TableCell align="right">{t("In kitchen stock")}</TableCell><TableCell align="right">{t("Already planned")}</TableCell><TableCell align="right">{t("Still to produce")}</TableCell></TableRow></TableHead>
          <TableBody>
            {plan.map((p) => <TableRow key={p.productId}><TableCell>{p.product}</TableCell><TableCell align="right">{fmtQty(p.required)}</TableCell><TableCell align="right">{fmtQty(p.inStock)}</TableCell><TableCell align="right">{fmtQty(p.planned)}</TableCell><TableCell align="right"><b>{fmtQty(p.toProduce)}</b></TableCell></TableRow>)}
            {plan.length === 0 && <TableRow><TableCell colSpan={5} align="center" sx={{ py: 3, color: 'text.secondary' }}>{t("No open requirements.")}</TableCell></TableRow>}
          </TableBody>
        </Table>
      </TableContainer>
      <Typography variant="subtitle2" color="text.secondary">{t("Requirements")}</Typography>
      <TableContainer component={Paper} sx={{ flex: 1, minHeight: 200 }}>
        <Table stickyHeader size="small">
          <TableHead><TableRow><TableCell>{t("Number")}</TableCell><TableCell>{t("Outlet")}</TableCell><TableCell>{t("Needed by")}</TableCell><TableCell>{t("Items")}</TableCell><TableCell>{t("By")}</TableCell><TableCell>{t("Status")}</TableCell><TableCell /></TableRow></TableHead>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.id} hover>
                <TableCell><b>{r.number}</b></TableCell><TableCell>{r.outlet}</TableCell><TableCell>{day(r.requiredDate)}</TableCell>
                <TableCell>{r.lines.map((l) => `${l.product} ${fmtQty(l.qty)}`).join(', ')}</TableCell><TableCell>{r.username || '-'}</TableCell><TableCell><KChip status={r.status} /></TableCell>
                <TableCell align="right"><Button onClick={() => setView(r)}>{t("Open")}</Button></TableCell>
              </TableRow>
            ))}
            {rows.length === 0 && <TableRow><TableCell colSpan={7} align="center" sx={{ py: 5, color: 'text.secondary' }}>{t("Nothing here yet.")}</TableCell></TableRow>}
          </TableBody>
        </Table>
      </TableContainer>
      <FormDialog open={Boolean(form)} onClose={() => setForm(null)} onSubmit={save} title={t("New outlet requirement")} error={formError} submitLabel="Save requirement">
        {form && <>
          <Stack direction="row" spacing={1.5} flexWrap="wrap" useFlexGap sx={{ mb: 2 }}>
            <OutletSelect outlets={outlets} value={form.outletId} onChange={(v) => setForm({ ...form, outletId: v })} />
            <TextField size="small" required type="date" label={t("Needed by")} value={form.requiredDate} InputLabelProps={{ shrink: true }} onChange={(e) => setForm({ ...form, requiredDate: e.target.value })} />
            <TextField size="small" label={t("Note")} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} sx={{ flex: 1, minWidth: 180 }} />
          </Stack>
          <ProductLines products={products} lines={form.lines} onChange={(lines) => setForm({ ...form, lines })} />
        </>}
      </FormDialog>
      <DetailDialog open={Boolean(view)} onClose={() => setView(null)} title={view?.number} meta={view && [['Outlet', view.outlet], ['Needed by', day(view.requiredDate)], ['By', view.username], ['Note', view.note]]}
        actions={view?.status === 'OPEN' && can('outlet_requirements.create') && <Button color="error" onClick={() => cancel(view)}>{t("Cancel requirement")}</Button>}>
        {view && <TableContainer component={Paper} variant="outlined"><Table size="small">
          <TableHead><TableRow><TableCell>{t("Product")}</TableCell><TableCell align="right">{t("Required")}</TableCell><TableCell align="right">{t("Sent")}</TableCell><TableCell align="right">{t("Remaining")}</TableCell></TableRow></TableHead>
          <TableBody>{view.lines.map((l) => <TableRow key={l.productId}><TableCell>{l.product}</TableCell><TableCell align="right">{fmtQty(l.qty)}</TableCell><TableCell align="right">{fmtQty(l.sentQty)}</TableCell><TableCell align="right">{fmtQty(l.remaining)}</TableCell></TableRow>)}</TableBody>
        </Table></TableContainer>}
      </DetailDialog>
    </Page>
  );
}
