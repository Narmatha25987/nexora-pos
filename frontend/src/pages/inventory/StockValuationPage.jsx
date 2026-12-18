import { useEffect, useState } from 'react';
import { Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from '@mui/material';
import { api } from '../../api.js';
import { t } from '../../i18n.js';
import { Kpi, OutletSelect, Page, qty, useLookups } from '../../components/stockKit.jsx';

export default function StockValuationPage() {
  const { outlets, fmt } = useLookups();
  const [outletId, setOutletId] = useState('all');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { api(`/api/stock/valuation?outletId=${outletId}`).then((d) => { setData(d); setError(''); }).catch((e) => setError(e.message)); }, [outletId]);
  const cats = Object.entries(data?.byCategory || {}).sort((a, b) => b[1] - a[1]);
  return (
    <Page title="Stock Valuation" subtitle="Quantity on hand multiplied by average cost" error={error}
      actions={<OutletSelect outlets={outlets} all value={outletId} onChange={setOutletId} />}>
      {data && (
        <Stack direction="row" spacing={1.5} flexWrap="wrap" useFlexGap>
          <Kpi label="Total stock value" value={fmt(data.total)} color="success.main" />
          <Kpi label="Items in stock" value={data.rows.length} />
          {cats.slice(0, 4).map(([c, v]) => <Kpi key={c} label={c || 'No category'} value={fmt(v)} />)}
          {data.byOutlet.map((o) => <Kpi key={o.id} label={o.name} value={fmt(o.value)} color="info.main" />)}
        </Stack>
      )}
      <TableContainer component={Paper} sx={{ flex: 1, minHeight: 240 }}>
        <Table stickyHeader size="small">
          <TableHead><TableRow>
            <TableCell>{t("Ingredient")}</TableCell><TableCell>{t("Category")}</TableCell><TableCell align="right">{t("On hand")}</TableCell>
            <TableCell align="right">{t("Average cost")}</TableCell><TableCell align="right">{t("Value")}</TableCell>
          </TableRow></TableHead>
          <TableBody>
            {(data?.rows || []).map((r) => (
              <TableRow key={r.ingredientId} hover>
                <TableCell>{r.name}</TableCell><TableCell>{r.category || '-'}</TableCell>
                <TableCell align="right">{qty(r.onHand)} {r.unit}</TableCell>
                <TableCell align="right">{fmt(r.costPerUnit)} / {r.unit}</TableCell>
                <TableCell align="right"><b>{fmt(r.value)}</b></TableCell>
              </TableRow>
            ))}
            {data && data.rows.length === 0 && <TableRow><TableCell colSpan={5} align="center" sx={{ py: 5, color: 'text.secondary' }}>{t("No stock recorded yet. Add opening stock under Stock Adjustments.")}</TableCell></TableRow>}
          </TableBody>
        </Table>
      </TableContainer>
      <Typography variant="caption" color="text.secondary">{t("Cost is the average cost kept on each ingredient.")}</Typography>
    </Page>
  );
}
