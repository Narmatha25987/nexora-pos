import { useEffect, useState } from 'react';
import { Alert, Button, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { api } from '../api.js';
import { t } from '../i18n.js';
import { OutletSelect, Page, defaultOutlet, qty as fmtQty, useLookups, when } from './stockKit.jsx';
import { DetailDialog, FormDialog } from './purchaseKit.jsx';
import { KChip, useProducts } from './kitchenKit.jsx';

// Shared by Production / Batch Processing (central kitchen) and Sub Kitchen & Local Preparation (inside an outlet).
export default function BatchBoard({ local = false, user, can = () => true }) {
  const { outlets, fmt } = useLookups();
  const products = useProducts();
  const create = can(local ? 'sub_kitchen.create' : 'production.create');
  const [outletId, setOutletId] = useState('');
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState(null);
  const [finish, setFinish] = useState(null);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const load = () => api(`/api/kitchen/batches?kind=${local ? 'LOCAL' : 'CENTRAL'}${local && outletId ? `&outletId=${outletId}` : ''}`).then(setRows).catch((e) => setError(e.message));
  useEffect(() => { if (local && outlets.length && outletId === '') setOutletId(defaultOutlet(outlets, user)); }, [outlets]);
  useEffect(() => { if (!local || outletId !== '') load(); }, [outletId]);

  const withRecipe = products.filter((p) => p.recipeCount > 0 || p.recipeCount === undefined);
  const plan = async (e) => {
    e.preventDefault();
    try { await api(local ? '/api/kitchen/local-batches' : '/api/kitchen/batches', { method: 'POST', body: JSON.stringify({ ...form, outletId: local ? outletId : undefined }) }); setForm(null); load(); } catch (err) { setFormError(err.message); }
  };
  const openFinish = async (b) => {
    setFormError('');
    try { const needs = await api(`/api/kitchen/batches/${b.id}/needs`); setFinish({ batch: b, producedQty: b.plannedQty, needs }); } catch (err) { setError(err.message); }
  };
  const refreshNeeds = async (producedQty) => {
    setFinish((f) => ({ ...f, producedQty }));
    if (Number(producedQty) > 0) api(`/api/kitchen/batches/${finish.batch.id}/needs?qty=${Number(producedQty)}`).then((needs) => setFinish((f) => ({ ...f, needs }))).catch(() => {});
  };
  const complete = async (e) => {
    e.preventDefault();
    try { await api(`/api/kitchen/batches/${finish.batch.id}/complete`, { method: 'POST', body: JSON.stringify({ producedQty: finish.producedQty }) }); setFinish(null); load(); } catch (err) { setFormError(err.message); }
  };
  const cancel = (b) => window.confirm(t("Cancel this batch?")) && api(`/api/kitchen/batches/${b.id}/cancel`, { method: 'POST' }).then(load).catch((e) => setError(e.message));
  const short = finish?.needs?.some((n) => n.onHand < n.qty);

  return (
    <Page title={local ? 'Sub Kitchen & Local Preparation' : 'Production / Batch Processing'}
      subtitle={local ? 'Prepare things inside the outlet. Materials come from the outlet stock and the result stays in the outlet.' : 'Plan a batch, then complete it to use the materials. Finished goods wait for a quality check.'} error={error}
      actions={<>{local && <OutletSelect outlets={outlets} value={outletId} onChange={setOutletId} />}{create && <Button variant="contained" startIcon={<AddIcon />} onClick={() => { setFormError(''); setForm({ productId: '', plannedQty: '', note: '' }); }}>{t("Plan a batch")}</Button>}</>}>
      <TableContainer component={Paper} sx={{ flex: 1, minHeight: 240 }}>
        <Table stickyHeader size="small">
          <TableHead><TableRow>
            <TableCell>{t("Batch")}</TableCell><TableCell>{t("Product")}</TableCell><TableCell>{t("Date")}</TableCell>{local && <TableCell>{t("Outlet")}</TableCell>}
            <TableCell align="right">{t("Planned")}</TableCell><TableCell align="right">{t("Produced")}</TableCell><TableCell align="right">{t("Material cost")}</TableCell>
            <TableCell>{t("Status")}</TableCell>{!local && <TableCell>{t("Quality")}</TableCell>}<TableCell />
          </TableRow></TableHead>
          <TableBody>
            {rows.map((b) => (
              <TableRow key={b.id} hover>
                <TableCell><b>{b.batchNo}</b></TableCell><TableCell>{b.product}</TableCell><TableCell>{when(b.createdAt)}</TableCell>{local && <TableCell>{b.outlet}</TableCell>}
                <TableCell align="right">{fmtQty(b.plannedQty)}</TableCell><TableCell align="right">{b.status === 'COMPLETED' ? fmtQty(b.producedQty) : '-'}</TableCell>
                <TableCell align="right">{b.status === 'COMPLETED' ? fmt(b.materialCost) : '-'}</TableCell>
                <TableCell><KChip status={b.status} /></TableCell>
                {!local && <TableCell>{b.status === 'COMPLETED' ? <KChip status={b.qcStatus} partial /> : '-'}</TableCell>}
                <TableCell align="right">{b.status === 'PLANNED' && create && <><Button onClick={() => openFinish(b)}>{t("Complete")}</Button><Button color="error" onClick={() => cancel(b)}>{t("Cancel")}</Button></>}</TableCell>
              </TableRow>
            ))}
            {rows.length === 0 && <TableRow><TableCell colSpan={10} align="center" sx={{ py: 5, color: 'text.secondary' }}>{t("Nothing here yet.")}</TableCell></TableRow>}
          </TableBody>
        </Table>
      </TableContainer>

      <FormDialog open={Boolean(form)} onClose={() => setForm(null)} onSubmit={plan} title={t("Plan a batch")} error={formError} submitLabel="Plan batch" maxWidth="sm">
        {form && <Stack spacing={1.75}>
          <TextField select size="small" required label={t("Product")} value={form.productId} onChange={(e) => setForm({ ...form, productId: e.target.value })} SelectProps={{ native: true }} InputLabelProps={{ shrink: true }}>
            <option value="" />{withRecipe.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </TextField>
          <TextField size="small" required type="number" label={t("Planned quantity")} value={form.plannedQty} inputProps={{ min: 0, step: 'any' }} onChange={(e) => setForm({ ...form, plannedQty: e.target.value })} />
          <TextField size="small" label={t("Note")} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
          <Typography variant="caption" color="text.secondary">{t("Materials come from the product's recipe (Masters > Recipes).")}</Typography>
        </Stack>}
      </FormDialog>

      <FormDialog open={Boolean(finish)} onClose={() => setFinish(null)} onSubmit={complete} title={finish && `${t("Complete batch")} ${finish.batch.batchNo}`} error={formError} submitLabel="Complete batch" maxWidth="sm">
        {finish && <Stack spacing={1.75}>
          <TextField size="small" required type="number" label={t("Quantity produced")} value={finish.producedQty} inputProps={{ min: 0, step: 'any' }} onChange={(e) => refreshNeeds(e.target.value)} />
          <TableContainer component={Paper} variant="outlined"><Table size="small">
            <TableHead><TableRow><TableCell>{t("Material")}</TableCell><TableCell align="right">{t("Needed")}</TableCell><TableCell align="right">{t("In stock")}</TableCell></TableRow></TableHead>
            <TableBody>{finish.needs.map((n) => <TableRow key={n.ingredientId}><TableCell>{n.ingredient}</TableCell><TableCell align="right">{fmtQty(n.qty)} {n.unit}</TableCell><TableCell align="right" sx={{ color: n.onHand < n.qty ? 'error.main' : undefined, fontWeight: 700 }}>{fmtQty(n.onHand)} {n.unit}</TableCell></TableRow>)}</TableBody>
          </Table></TableContainer>
          {short && <Alert severity="warning">{t("Some materials are short. Receive or adjust stock first.")}</Alert>}
        </Stack>}
      </FormDialog>
    </Page>
  );
}
