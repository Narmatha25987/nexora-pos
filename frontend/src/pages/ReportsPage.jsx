import { useEffect, useState } from 'react';
import {
  Alert, Box, Chip, LinearProgress, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import { api } from '../api.js';
import { money } from '../pricing.js';

const pad = (n) => String(n).padStart(2, '0');
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const daysAgo = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return iso(d); };
const PRESETS = {
  today: ['Today', () => [daysAgo(0), daysAgo(0)]],
  yesterday: ['Yesterday', () => [daysAgo(1), daysAgo(1)]],
  week: ['Last 7 days', () => [daysAgo(6), daysAgo(0)]],
  month: ['This month', () => { const d = new Date(); return [iso(new Date(d.getFullYear(), d.getMonth(), 1)), iso(d)]; }],
};
const LABEL = { cash: 'Cash', upi: 'UPI', card: 'Card', wallet: 'Wallet', credit: 'Credit (unpaid)', DINE_IN: 'Dine in', TAKEAWAY: 'Takeaway' };
const prettyDate = (key) => new Date(`${key}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' });

function Kpi({ label, value, tone }) {
  return (
    <Paper sx={{ p: 2, borderLeft: '4px solid', borderColor: tone || 'primary.main' }}>
      <Typography variant="body2" color="text.secondary">{label}</Typography>
      <Typography variant="h5" sx={{ mt: 0.5 }}>{value}</Typography>
    </Paper>
  );
}

function Block({ title, children }) {
  return (
    <Paper sx={{ overflow: 'hidden' }}>
      <Typography fontWeight={700} sx={{ p: 1.5, pb: 1 }}>{title}</Typography>
      <TableContainer>{children}</TableContainer>
    </Paper>
  );
}

const Empty = ({ cols }) => <TableRow><TableCell colSpan={cols} align="center" sx={{ py: 3, color: 'text.secondary' }}>No sales in this period.</TableCell></TableRow>;

export default function ReportsPage() {
  const [preset, setPreset] = useState('today');
  const [[from, to], setRange] = useState(PRESETS.today[1]());
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!from || !to || to < from) { setError('Choose a valid date range.'); return undefined; }
    let live = true;
    const start = new Date(`${from}T00:00:00`);
    const end = new Date(`${to}T00:00:00`);
    end.setDate(end.getDate() + 1);
    api(`/api/reports/sales?from=${encodeURIComponent(start.toISOString())}&to=${encodeURIComponent(end.toISOString())}&tz=${start.getTimezoneOffset()}`)
      .then((d) => { if (live) { setData(d); setError(''); } })
      .catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [from, to]);

  const pick = (key) => { setPreset(key); setRange(PRESETS[key][1]()); };
  const fmt = (n) => (data ? money(n, data) : '');
  const maxDay = Math.max(1, ...(data?.daily.map((d) => d.amount) || [0]));
  const maxProduct = Math.max(1, ...(data?.topProducts.map((p) => p.amount) || [0]));

  return (
    <Box sx={{ height: '100%', overflowY: 'auto', p: 2 }}>
      <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" rowGap={1} sx={{ mb: 1.5 }}>
        <Box flex={1} minWidth={180}>
          <Typography variant="h5" color="secondary">Sales report</Typography>
          <Typography variant="body2" color="text.secondary">Billed orders, counted on the day they were paid. Cancelled orders are left out.</Typography>
        </Box>
        {Object.entries(PRESETS).map(([key, [label]]) => (
          <Chip key={key} label={label} clickable color={preset === key ? 'primary' : 'default'} onClick={() => pick(key)} sx={{ height: 38, fontWeight: 600, ...(preset !== key ? { bgcolor: '#fff' } : {}) }} />
        ))}
        <TextField size="small" type="date" label="From" value={from} sx={{ bgcolor: '#fff' }} slotProps={{ inputLabel: { shrink: true } }} onChange={(e) => { setPreset('custom'); setRange([e.target.value, to]); }} />
        <TextField size="small" type="date" label="To" value={to} sx={{ bgcolor: '#fff' }} slotProps={{ inputLabel: { shrink: true } }} onChange={(e) => { setPreset('custom'); setRange([from, e.target.value]); }} />
      </Stack>

      {error && <Alert severity="error" sx={{ mb: 1.5 }}>{error}</Alert>}
      {data && (
        <Stack spacing={1.5}>
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 1.5 }}>
            <Kpi label="Total sales" value={fmt(data.totals.sales)} />
            <Kpi label="Bills" value={data.totals.bills} tone="secondary.main" />
            <Kpi label="Average bill" value={fmt(data.totals.average)} tone="secondary.main" />
            <Kpi label={`${data.taxName || 'Tax'} included`} value={fmt(data.totals.tax)} tone="success.main" />
            <Kpi label="Discounts given" value={fmt(data.totals.discount)} tone="warning.main" />
            <Kpi label="Credit not yet paid" value={fmt(data.totals.creditOutstanding)} tone="error.main" />
          </Box>

          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' }, gap: 1.5, alignItems: 'start' }}>
            <Block title="Payment modes">
              <Table size="small">
                <TableHead><TableRow><TableCell>Mode</TableCell><TableCell align="right">Bills</TableCell><TableCell align="right">Amount</TableCell></TableRow></TableHead>
                <TableBody>
                  {data.byPayment.map((r) => <TableRow key={r.key}><TableCell>{LABEL[r.key] || r.key}</TableCell><TableCell align="right">{r.bills}</TableCell><TableCell align="right">{fmt(r.amount)}</TableCell></TableRow>)}
                  {data.byPayment.length === 0 && <Empty cols={3} />}
                </TableBody>
              </Table>
            </Block>
            <Block title="Dine in and takeaway">
              <Table size="small">
                <TableHead><TableRow><TableCell>Type</TableCell><TableCell align="right">Bills</TableCell><TableCell align="right">Amount</TableCell></TableRow></TableHead>
                <TableBody>
                  {data.byType.map((r) => <TableRow key={r.key}><TableCell>{LABEL[r.key] || r.key}</TableCell><TableCell align="right">{r.bills}</TableCell><TableCell align="right">{fmt(r.amount)}</TableCell></TableRow>)}
                  {data.byType.length === 0 && <Empty cols={3} />}
                </TableBody>
              </Table>
            </Block>
          </Box>

          <Block title="Top products">
            <Table size="small">
              <TableHead><TableRow><TableCell>Product</TableCell><TableCell align="right">Qty sold</TableCell><TableCell align="right">Amount</TableCell><TableCell sx={{ width: '28%' }} /></TableRow></TableHead>
              <TableBody>
                {data.topProducts.map((p) => (
                  <TableRow key={p.name}>
                    <TableCell>{p.name}</TableCell><TableCell align="right">{p.qty}</TableCell><TableCell align="right">{fmt(p.amount)}</TableCell>
                    <TableCell><LinearProgress variant="determinate" value={(p.amount / maxProduct) * 100} sx={{ height: 8, borderRadius: 4 }} /></TableCell>
                  </TableRow>
                ))}
                {data.topProducts.length === 0 && <Empty cols={4} />}
              </TableBody>
            </Table>
          </Block>

          <Block title="Day by day">
            <Table size="small">
              <TableHead><TableRow><TableCell>Date</TableCell><TableCell align="right">Bills</TableCell><TableCell align="right">Amount</TableCell><TableCell sx={{ width: '28%' }} /></TableRow></TableHead>
              <TableBody>
                {data.daily.map((d) => (
                  <TableRow key={d.date}>
                    <TableCell>{prettyDate(d.date)}</TableCell><TableCell align="right">{d.bills}</TableCell><TableCell align="right">{fmt(d.amount)}</TableCell>
                    <TableCell><LinearProgress variant="determinate" value={(d.amount / maxDay) * 100} color="secondary" sx={{ height: 8, borderRadius: 4 }} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Block>
        </Stack>
      )}
    </Box>
  );
}
