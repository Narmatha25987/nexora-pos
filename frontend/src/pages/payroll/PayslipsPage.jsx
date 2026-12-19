import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField } from '@mui/material';
import { api } from '../../api.js';
import { t } from '../../i18n.js';
import { Page, useLookups } from '../../components/stockKit.jsx';
import { MonthField, PayChip, days, monthLabel, thisMonth, ymd } from '../../components/payrollKit.jsx';

function Slip({ p, settings, fmt, id }) {
  const row = (label, value, bold) => <tr><td style={{ padding: '2px 0', fontWeight: bold ? 700 : 400 }}>{label}</td><td style={{ textAlign: 'right', fontWeight: bold ? 700 : 400 }}>{value}</td></tr>;
  const unpaid = p.absentDays + p.halfDays * 0.5 + p.unpaidLeaveDays;
  return (
    <div id={id} style={{ width: '100%', fontSize: 14 }}>
      <h2 style={{ margin: 0 }}>{settings.shopName}</h2>
      <h3 style={{ margin: '4px 0 12px' }}>{t("Payslip")} - {monthLabel(p.month)}</h3>
      <table style={{ width: '100%', marginBottom: 12 }}><tbody>
        <tr><td><b>{p.name}</b> ({p.code})<br />{p.designation}{p.department ? ` · ${p.department}` : ''}</td>
          <td style={{ textAlign: 'right' }}>{p.paidDate ? `${t("Paid on {0} by {1}.", [ymd(p.paidDate), p.payMethod === 'CASH' ? t("Cash") : t("Bank transfer")])}` : t("Not paid yet")}</td></tr>
      </tbody></table>
      <table style={{ width: '100%', marginBottom: 8 }}><tbody>
        {row(t("Days present"), days(p.presentDays))}{row(t("Paid leave days"), days(p.paidLeaveDays))}{row(t("Unpaid days"), days(unpaid))}{row(t("Overtime (hours)"), days(p.overtimeHours))}
      </tbody></table>
      <hr />
      <b>{t("Earnings")}</b>
      <table style={{ width: '100%' }}><tbody>
        {row(t("Basic salary"), fmt(p.basic))}{p.housing > 0 && row(t("Housing allowance"), fmt(p.housing))}{p.transport > 0 && row(t("Transport allowance"), fmt(p.transport))}{p.otherAllowance > 0 && row(t("Other allowance"), fmt(p.otherAllowance))}
        {p.overtimePay > 0 && row(t("Overtime pay"), fmt(p.overtimePay))}{p.bonus > 0 && row(t("Bonus"), fmt(p.bonus))}{p.otherEarnings > 0 && row(t("Other earnings"), fmt(p.otherEarnings))}
        {row(t("Gross pay"), fmt(p.gross), true)}
      </tbody></table>
      <hr />
      <b>{t("Deductions")}</b>
      <table style={{ width: '100%' }}><tbody>
        {p.absenceDeduction > 0 && row(t("Absence and unpaid days"), `- ${fmt(p.absenceDeduction)}`)}{p.socialSecurity > 0 && row(t("Social security"), `- ${fmt(p.socialSecurity)}`)}
        {p.advanceDeduction > 0 && row(t("Advance recovery"), `- ${fmt(p.advanceDeduction)}`)}{p.otherDeduction > 0 && row(t("Other deduction"), `- ${fmt(p.otherDeduction)}`)}
        {row(t("Total deductions"), `- ${fmt(p.deductions)}`, true)}
      </tbody></table>
      <hr />
      <table style={{ width: '100%', fontSize: 16 }}><tbody>{row(t("Net pay"), fmt(p.netPay), true)}</tbody></table>
      {p.note && <p>{p.note}</p>}
    </div>
  );
}

export default function PayslipsPage() {
  const { fmt, settings } = useLookups();
  const [month, setMonth] = useState(thisMonth());
  const [rows, setRows] = useState([]);
  const [search, setSearch] = useState('');
  const [view, setView] = useState(null);
  const [printing, setPrinting] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { api(`/api/payroll/payslips?month=${month}`).then(setRows).catch((e) => setError(e.message)); }, [month]);
  useEffect(() => {
    if (!printing) return undefined;
    const done = () => setPrinting(null);
    window.addEventListener('afterprint', done);
    const timer = setTimeout(() => window.print(), 100);
    return () => { clearTimeout(timer); window.removeEventListener('afterprint', done); };
  }, [printing]);
  const shown = rows.filter((p) => `${p.code} ${p.name}`.toLowerCase().includes(search.toLowerCase()));
  return (
    <Page title="Payslips" subtitle="Slips appear here once the month's salary run is approved." error={error}>
      <Stack direction="row" spacing={2} flexWrap="wrap" useFlexGap>
        <MonthField value={month} onChange={setMonth} />
        <TextField size="small" label={t("Search")} value={search} onChange={(e) => setSearch(e.target.value)} sx={{ bgcolor: 'background.paper', width: 240 }} />
      </Stack>
      <TableContainer component={Paper}>
        <Table size="small">
          <TableHead><TableRow><TableCell>{t("Employee")}</TableCell><TableCell>{t("Month")}</TableCell><TableCell align="right">{t("Gross pay")}</TableCell><TableCell align="right">{t("Deductions")}</TableCell><TableCell align="right">{t("Net pay")}</TableCell><TableCell>{t("Status")}</TableCell><TableCell /></TableRow></TableHead>
          <TableBody>
            {shown.map((p) => (
              <TableRow key={p.id} hover>
                <TableCell><b>{p.name}</b><br /><small>{p.code}</small></TableCell><TableCell>{monthLabel(p.month)}</TableCell><TableCell align="right">{fmt(p.gross)}</TableCell><TableCell align="right">{fmt(p.deductions)}</TableCell><TableCell align="right"><b>{fmt(p.netPay)}</b></TableCell>
                <TableCell><PayChip status={p.runStatus} /></TableCell><TableCell align="right"><Button size="small" onClick={() => setView(p)}>{t("View")}</Button></TableCell>
              </TableRow>
            ))}
            {shown.length === 0 && <TableRow><TableCell colSpan={7} align="center" sx={{ py: 3, color: 'text.secondary' }}>{t("No payslips for this month yet.")}</TableCell></TableRow>}
          </TableBody>
        </Table>
      </TableContainer>
      <Dialog open={Boolean(view)} onClose={() => setView(null)} fullWidth maxWidth="sm">
        <DialogTitle>{t("Payslip")}</DialogTitle>
        <DialogContent>{view && <Slip p={view} settings={settings} fmt={fmt} />}</DialogContent>
        <DialogActions><Button onClick={() => setPrinting(view)}>{t("Print")}</Button><Button onClick={() => setView(null)}>{t("Close")}</Button></DialogActions>
      </Dialog>
      {printing && createPortal(<div id="ticket" style={{ width: '190mm' }}><Slip p={printing} settings={settings} fmt={fmt} /></div>, document.body)}
    </Page>
  );
}
