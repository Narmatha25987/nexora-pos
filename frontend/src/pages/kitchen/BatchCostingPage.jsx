import { useEffect, useState } from 'react';
import { Button, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow } from '@mui/material';
import { api } from '../../api.js';
import { t } from '../../i18n.js';
import { Kpi, Page, qty as fmtQty, useLookups, when } from '../../components/stockKit.jsx';
import { DetailDialog } from '../../components/purchaseKit.jsx';
import { KChip } from '../../components/kitchenKit.jsx';

export default function BatchCostingPage() {
  const { fmt } = useLookups();
  const [rows, setRows] = useState([]);
  const [view, setView] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { api('/api/kitchen/batches?status=COMPLETED').then(setRows).catch((e) => setError(e.message)); }, []);
  const totalCost = rows.reduce((s, b) => s + b.materialCost, 0);
  const lost = rows.reduce((s, b) => s + (b.producedQty > 0 ? (b.materialCost * b.rejectedQty) / b.producedQty : 0), 0);
  return (
    <Page title="Batch Production & Costing" subtitle="The real material cost of every batch, and the cost of one unit" error={error}>
      <Stack direction="row" spacing={1.5} flexWrap="wrap" useFlexGap>
        <Kpi label="Batches" value={rows.length} /><Kpi label="Total material cost" value={fmt(totalCost)} color="warning.main" /><Kpi label="Lost to rejects" value={fmt(lost)} color="error.main" />
      </Stack>
      <TableContainer component={Paper} sx={{ flex: 1, minHeight: 240 }}>
        <Table stickyHeader size="small">
          <TableHead><TableRow>
            <TableCell>{t("Batch")}</TableCell><TableCell>{t("Product")}</TableCell><TableCell>{t("Date")}</TableCell><TableCell align="right">{t("Produced")}</TableCell><TableCell align="right">{t("Passed")}</TableCell>
            <TableCell align="right">{t("Material cost")}</TableCell><TableCell align="right">{t("Cost per unit")}</TableCell><TableCell align="right">{t("Yield")}</TableCell><TableCell>{t("Quality")}</TableCell><TableCell />
          </TableRow></TableHead>
          <TableBody>
            {rows.map((b) => (
              <TableRow key={b.id} hover>
                <TableCell><b>{b.batchNo}</b></TableCell><TableCell>{b.product}</TableCell><TableCell>{when(b.completedAt)}</TableCell>
                <TableCell align="right">{fmtQty(b.producedQty)}</TableCell><TableCell align="right">{b.qcStatus === 'PENDING' ? '-' : fmtQty(b.passedQty)}</TableCell>
                <TableCell align="right">{fmt(b.materialCost)}</TableCell><TableCell align="right"><b>{fmt(b.costPerUnit)}</b></TableCell><TableCell align="right">{b.yieldPercent == null ? '-' : `${b.yieldPercent}%`}</TableCell>
                <TableCell><KChip status={b.qcStatus} partial /></TableCell><TableCell align="right"><Button onClick={() => setView(b)}>{t("Open")}</Button></TableCell>
              </TableRow>
            ))}
            {rows.length === 0 && <TableRow><TableCell colSpan={10} align="center" sx={{ py: 5, color: 'text.secondary' }}>{t("Nothing here yet.")}</TableCell></TableRow>}
          </TableBody>
        </Table>
      </TableContainer>
      <DetailDialog open={Boolean(view)} onClose={() => setView(null)} title={view && `${view.batchNo} - ${view.product}`} meta={view && [['Outlet', view.outlet], ['Material cost', fmt(view.materialCost)], ['Cost per unit', fmt(view.costPerUnit)], ['By', view.username], ['Quality note', view.qcNote]]}>
        {view && <TableContainer component={Paper} variant="outlined"><Table size="small">
          <TableHead><TableRow><TableCell>{t("Material")}</TableCell><TableCell align="right">{t("Used")}</TableCell><TableCell align="right">{t("Cost")}</TableCell><TableCell align="right">{t("Total")}</TableCell></TableRow></TableHead>
          <TableBody>{view.materials.map((m) => <TableRow key={m.ingredientId}><TableCell>{m.ingredient}</TableCell><TableCell align="right">{fmtQty(m.qty)} {m.unit}</TableCell><TableCell align="right">{fmt(m.unitCost)} / {m.unit}</TableCell><TableCell align="right">{fmt(m.total)}</TableCell></TableRow>)}</TableBody>
        </Table></TableContainer>}
      </DetailDialog>
    </Page>
  );
}
