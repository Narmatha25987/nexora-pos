import { useEffect, useState } from 'react';
import { Button, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from '@mui/material';
import { api } from '../../api.js';
import { t } from '../../i18n.js';
import { Page, qty as fmtQty, when } from '../../components/stockKit.jsx';
import { FormDialog } from '../../components/purchaseKit.jsx';
import { KChip } from '../../components/kitchenKit.jsx';

export default function QualityControlPage({ can = () => true }) {
  const [rows, setRows] = useState([]);
  const [check, setCheck] = useState(null);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const load = () => api('/api/kitchen/batches?kind=CENTRAL&status=COMPLETED').then(setRows).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);
  const waiting = rows.filter((b) => b.qcStatus === 'PENDING');
  const checked = rows.filter((b) => b.qcStatus !== 'PENDING');
  const rejected = check ? Math.max(0, Math.round((check.batch.producedQty - Number(check.passedQty || 0)) * 1000) / 1000) : 0;
  const save = async (e) => {
    e.preventDefault();
    try { await api(`/api/kitchen/batches/${check.batch.id}/qc`, { method: 'POST', body: JSON.stringify({ passedQty: Number(check.passedQty), rejectedQty: rejected, note: check.note }) }); setCheck(null); load(); } catch (err) { setFormError(err.message); }
  };
  const table = (list, action) => (
    <TableContainer component={Paper} sx={{ minHeight: 120 }}>
      <Table size="small">
        <TableHead><TableRow><TableCell>{t("Batch")}</TableCell><TableCell>{t("Product")}</TableCell><TableCell>{t("Date")}</TableCell><TableCell align="right">{t("Produced")}</TableCell>{!action && <><TableCell align="right">{t("Passed")}</TableCell><TableCell align="right">{t("Rejected")}</TableCell><TableCell>{t("Result")}</TableCell><TableCell>{t("Note")}</TableCell></>}<TableCell /></TableRow></TableHead>
        <TableBody>
          {list.map((b) => (
            <TableRow key={b.id} hover>
              <TableCell><b>{b.batchNo}</b></TableCell><TableCell>{b.product}</TableCell><TableCell>{when(b.completedAt)}</TableCell><TableCell align="right">{fmtQty(b.producedQty)}</TableCell>
              {!action && <><TableCell align="right">{fmtQty(b.passedQty)}</TableCell><TableCell align="right">{fmtQty(b.rejectedQty)}</TableCell><TableCell><KChip status={b.qcStatus} partial /></TableCell><TableCell>{b.qcNote || '-'}</TableCell></>}
              <TableCell align="right">{action && can('quality_control.create') && <Button variant="contained" size="small" onClick={() => { setFormError(''); setCheck({ batch: b, passedQty: b.producedQty, note: '' }); }}>{t("Check")}</Button>}</TableCell>
            </TableRow>
          ))}
          {list.length === 0 && <TableRow><TableCell colSpan={8} align="center" sx={{ py: 3, color: 'text.secondary' }}>{t("Nothing here yet.")}</TableCell></TableRow>}
        </TableBody>
      </Table>
    </TableContainer>
  );
  return (
    <Page title="Finished Goods & Quality Control" subtitle="Check what the kitchen made. Only what passes goes into finished stock." error={error}>
      <Typography variant="subtitle2" color="text.secondary">{t("Waiting for a quality check")}</Typography>
      {table(waiting, true)}
      <Typography variant="subtitle2" color="text.secondary">{t("Checked")}</Typography>
      {table(checked, false)}
      <FormDialog open={Boolean(check)} onClose={() => setCheck(null)} onSubmit={save} title={check && `${t("Quality check")} ${check.batch.batchNo}`} error={formError} submitLabel="Save result" maxWidth="xs">
        {check && <Stack spacing={1.75}>
          <Typography>{check.batch.product}: {t("{0} made", [fmtQty(check.batch.producedQty)])}</Typography>
          <TextField size="small" required type="number" label={t("Passed")} value={check.passedQty} inputProps={{ min: 0, max: check.batch.producedQty, step: 'any' }} onChange={(e) => setCheck({ ...check, passedQty: e.target.value })} />
          <TextField size="small" disabled label={t("Rejected")} value={rejected} />
          {rejected > 0 && <TextField size="small" required label={t("Why was it rejected?")} value={check.note} onChange={(e) => setCheck({ ...check, note: e.target.value })} />}
        </Stack>}
      </FormDialog>
    </Page>
  );
}
