import { useEffect, useState } from 'react';
import { MenuItem, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField } from '@mui/material';
import { api } from '../../api.js';
import { t } from '../../i18n.js';
import { Kpi, OutletSelect, Page, qty as fmtQty, useLookups } from '../../components/stockKit.jsx';

export default function RmConsumptionPage() {
  const { outlets, fmt } = useLookups();
  const [outletId, setOutletId] = useState('all');
  const [days, setDays] = useState(30);
  const [data, setData] = useState({ rows: [], totalCost: 0 });
  const [error, setError] = useState('');
  useEffect(() => { api(`/api/kitchen/consumption?days=${days}${outletId !== 'all' ? `&outletId=${outletId}` : ''}`).then((d) => { setData(d); setError(''); }).catch((e) => setError(e.message)); }, [outletId, days]);
  return (
    <Page title="Raw Material Consumption" subtitle="Materials used by production batches" error={error}
      actions={<><TextField select size="small" value={days} onChange={(e) => setDays(e.target.value)} sx={{ minWidth: 150, bgcolor: 'background.paper' }}>{[7, 30, 90, 365].map((d) => <MenuItem key={d} value={d}>{t("Last {0} days", [d])}</MenuItem>)}</TextField>
        <OutletSelect outlets={outlets} all value={outletId} onChange={setOutletId} /></>}>
      <Stack direction="row" spacing={1.5}><Kpi label="Materials used (cost)" value={fmt(data.totalCost)} color="warning.main" /><Kpi label="Materials" value={data.rows.length} /></Stack>
      <TableContainer component={Paper} sx={{ flex: 1, minHeight: 240 }}>
        <Table stickyHeader size="small">
          <TableHead><TableRow><TableCell>{t("Ingredient")}</TableCell><TableCell>{t("Outlet")}</TableCell><TableCell align="right">{t("Used")}</TableCell><TableCell align="right">{t("Cost")}</TableCell><TableCell align="right">{t("Batches")}</TableCell></TableRow></TableHead>
          <TableBody>
            {data.rows.map((r) => <TableRow key={`${r.outletId}-${r.ingredientId}`} hover><TableCell>{r.ingredient}</TableCell><TableCell>{r.outlet}</TableCell><TableCell align="right">{fmtQty(r.qty)} {r.unit}</TableCell><TableCell align="right">{fmt(r.cost)}</TableCell><TableCell align="right">{r.batches}</TableCell></TableRow>)}
            {data.rows.length === 0 && <TableRow><TableCell colSpan={5} align="center" sx={{ py: 5, color: 'text.secondary' }}>{t("No materials used in this period.")}</TableCell></TableRow>}
          </TableBody>
        </Table>
      </TableContainer>
    </Page>
  );
}
