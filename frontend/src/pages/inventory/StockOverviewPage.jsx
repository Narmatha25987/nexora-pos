import { useEffect, useMemo, useState } from 'react';
import { Chip, MenuItem, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField } from '@mui/material';
import { api } from '../../api.js';
import { t } from '../../i18n.js';
import { Kpi, OutletSelect, Page, StockChip, defaultOutlet, qty, useLookups } from '../../components/stockKit.jsx';

export default function StockOverviewPage({ user }) {
  const { outlets, fmt } = useLookups();
  const [outletId, setOutletId] = useState('');
  const [data, setData] = useState(null);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('ALL');
  const [error, setError] = useState('');

  useEffect(() => { if (outlets.length && outletId === '') setOutletId(defaultOutlet(outlets, user)); }, [outlets]);
  useEffect(() => {
    if (outletId === '') return;
    api(`/api/stock/overview?outletId=${outletId}`).then((d) => { setData(d); setError(''); }).catch((e) => setError(e.message));
  }, [outletId]);

  const rows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (data?.rows || []).filter((r) => (status === 'ALL' || r.status === status) && (!term || `${r.name} ${r.sku} ${r.category}`.toLowerCase().includes(term)));
  }, [data, search, status]);
  const totals = data?.totals;

  return (
    <Page title="Stock Overview" subtitle="Raw materials on hand, with low-stock alerts" error={error}
      actions={<><TextField size="small" placeholder={t("Search")} value={search} onChange={(e) => setSearch(e.target.value)} sx={{ bgcolor: 'background.paper' }} />
        <TextField select size="small" value={status} onChange={(e) => setStatus(e.target.value)} sx={{ minWidth: 150, bgcolor: 'background.paper' }}>
          <MenuItem value="ALL">{t("All items")}</MenuItem><MenuItem value="LOW">{t("Low")}</MenuItem><MenuItem value="OUT">{t("Out of stock")}</MenuItem><MenuItem value="OK">{t("In stock")}</MenuItem>
        </TextField>
        <OutletSelect outlets={outlets} all value={outletId} onChange={setOutletId} /></>}>
      {totals && (
        <Stack direction="row" spacing={1.5} flexWrap="wrap" useFlexGap>
          <Kpi label="Items" value={totals.items} />
          <Kpi label="Low stock" value={totals.low} color="warning.main" />
          <Kpi label="Out of stock" value={totals.out} color="error.main" />
          <Kpi label="Stock value" value={fmt(totals.value)} color="success.main" />
        </Stack>
      )}
      <TableContainer component={Paper} sx={{ flex: 1, minHeight: 240 }}>
        <Table stickyHeader size="small">
          <TableHead><TableRow>
            <TableCell>{t("Code")}</TableCell><TableCell>{t("Ingredient")}</TableCell><TableCell>{t("Category")}</TableCell>
            <TableCell align="right">{t("On hand")}</TableCell><TableCell align="right">{t("Reorder level")}</TableCell>
            <TableCell align="right">{t("Value")}</TableCell><TableCell>{t("Status")}</TableCell>
          </TableRow></TableHead>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.ingredientId} hover>
                <TableCell>{r.sku}</TableCell><TableCell>{r.name}</TableCell><TableCell>{r.category || '-'}</TableCell>
                <TableCell align="right"><b>{qty(r.onHand)}</b> {r.unit}</TableCell>
                <TableCell align="right">{r.reorderLevel ? `${qty(r.reorderLevel)} ${r.unit}` : '-'}</TableCell>
                <TableCell align="right">{fmt(r.value)}</TableCell><TableCell><StockChip status={r.status} /></TableCell>
              </TableRow>
            ))}
            {rows.length === 0 && <TableRow><TableCell colSpan={7} align="center" sx={{ py: 5, color: 'text.secondary' }}>{t("Nothing here yet.")}</TableCell></TableRow>}
          </TableBody>
        </Table>
      </TableContainer>
      <Chip size="small" variant="outlined" label={t("Set a reorder level on each ingredient (Masters > Ingredient Master) to get low-stock alerts.")} sx={{ alignSelf: 'flex-start' }} />
    </Page>
  );
}
