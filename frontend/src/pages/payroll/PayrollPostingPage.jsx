import { useEffect, useState } from 'react';
import { Alert, Button, Paper, Table, TableBody, TableCell, TableContainer, TableHead, TableRow } from '@mui/material';
import { api } from '../../api.js';
import { t } from '../../i18n.js';
import { Page, useLookups, when } from '../../components/stockKit.jsx';
import { DetailDialog } from '../../components/purchaseKit.jsx';
import { PayChip, monthLabel } from '../../components/payrollKit.jsx';

const KIND = { ACCRUAL: 'Salary expense (when approved)', PAYMENT: 'Salary payment (when paid)' };

export default function PayrollPostingPage({ can = () => true }) {
  const { fmt } = useLookups();
  const [rows, setRows] = useState([]);
  const [view, setView] = useState(null);
  const [error, setError] = useState('');
  const load = () => api('/api/payroll/postings').then(setRows).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);
  const send = async (r) => {
    setError('');
    try { await api(`/api/payroll/runs/${r.runId}/post`, { method: 'POST', body: JSON.stringify({ kind: r.kind }) }); load(); } catch (e) { setError(e.message); }
  };
  return (
    <Page title="Payroll Posting" subtitle="Each approved salary run makes a salary expense entry; once paid it makes a payment entry. Send them to Finance here." error={error}>
      <Alert severity="info">{t("The Finance module is not built yet. Entries you send are saved and will appear in the books when Finance is switched on.")}</Alert>
      <TableContainer component={Paper}>
        <Table size="small">
          <TableHead><TableRow><TableCell>{t("Run")}</TableCell><TableCell>{t("Month")}</TableCell><TableCell>{t("Entry")}</TableCell><TableCell align="right">{t("Amount")}</TableCell><TableCell>{t("Status")}</TableCell><TableCell>{t("Sent")}</TableCell><TableCell /></TableRow></TableHead>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={`${r.runId}-${r.kind}`} hover>
                <TableCell><b>{r.number}</b></TableCell><TableCell>{monthLabel(r.month)}</TableCell><TableCell>{t(KIND[r.kind])}</TableCell><TableCell align="right">{fmt(r.total)}</TableCell>
                <TableCell><PayChip status={r.status} /></TableCell><TableCell>{r.postedAt ? `${when(r.postedAt)} · ${r.postedBy}` : '-'}</TableCell>
                <TableCell align="right">
                  <Button size="small" onClick={() => setView(r)}>{t("View entry")}</Button>
                  {r.status === 'PENDING' && can('payroll_posting.post') && <Button size="small" variant="contained" sx={{ ml: 1 }} onClick={() => send(r)}>{t("Send to Finance")}</Button>}
                </TableCell>
              </TableRow>
            ))}
            {rows.length === 0 && <TableRow><TableCell colSpan={7} align="center" sx={{ py: 3, color: 'text.secondary' }}>{t("Approve a salary run to see its entries here.")}</TableCell></TableRow>}
          </TableBody>
        </Table>
      </TableContainer>
      <DetailDialog open={Boolean(view)} onClose={() => setView(null)} title={view && `${view.number} - ${t(KIND[view.kind])}`}>
        {view && <Table size="small">
          <TableHead><TableRow><TableCell>{t("Account")}</TableCell><TableCell align="right">{t("Debit")}</TableCell><TableCell align="right">{t("Credit")}</TableCell></TableRow></TableHead>
          <TableBody>{view.lines.map((l, i) => <TableRow key={i}><TableCell>{t(l.account)}</TableCell><TableCell align="right">{l.debit ? fmt(l.debit) : ''}</TableCell><TableCell align="right">{l.credit ? fmt(l.credit) : ''}</TableCell></TableRow>)}</TableBody>
        </Table>}
      </DetailDialog>
    </Page>
  );
}
