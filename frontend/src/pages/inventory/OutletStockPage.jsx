import { useEffect, useMemo, useState } from 'react';
import { Paper, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField } from '@mui/material';
import { api } from '../../api.js';
import { t } from '../../i18n.js';
import { Page, qty } from '../../components/stockKit.jsx';

export default function OutletStockPage() {
  const [data, setData] = useState({ outlets: [], rows: [] });
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  useEffect(() => { api('/api/stock/by-outlet').then(setData).catch((e) => setError(e.message)); }, []);
  const rows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return data.rows.filter((r) => !term || `${r.name} ${r.sku}`.toLowerCase().includes(term));
  }, [data, search]);
  return (
    <Page title="Outlet Stock" subtitle="Every ingredient against every outlet" error={error}
      actions={<TextField size="small" placeholder={t("Search")} value={search} onChange={(e) => setSearch(e.target.value)} sx={{ bgcolor: 'background.paper' }} />}>
      <TableContainer component={Paper} sx={{ flex: 1, minHeight: 240 }}>
        <Table stickyHeader size="small">
          <TableHead><TableRow>
            <TableCell>{t("Ingredient")}</TableCell>
            {data.outlets.map((o) => <TableCell key={o.id} align="right">{o.name}</TableCell>)}
            <TableCell align="right">{t("Total")}</TableCell>
          </TableRow></TableHead>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.ingredientId} hover>
                <TableCell>{r.name} <small>({r.unit})</small></TableCell>
                {data.outlets.map((o) => {
                  const v = r.perOutlet[o.id] ?? 0;
                  return <TableCell key={o.id} align="right" sx={{ color: v <= 0 ? 'error.main' : r.reorderLevel && v <= r.reorderLevel ? 'warning.main' : undefined }}>{qty(v)}</TableCell>;
                })}
                <TableCell align="right"><b>{qty(r.total)}</b></TableCell>
              </TableRow>
            ))}
            {rows.length === 0 && <TableRow><TableCell colSpan={data.outlets.length + 2} align="center" sx={{ py: 5, color: 'text.secondary' }}>{t("Nothing here yet.")}</TableCell></TableRow>}
          </TableBody>
        </Table>
      </TableContainer>
    </Page>
  );
}
