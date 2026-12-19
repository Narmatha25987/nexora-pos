import { useEffect, useState } from 'react';
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from '@mui/material';
import { api } from '../../api.js';
import { t } from '../../i18n.js';
import { Kpi, Page, useLookups } from '../../components/stockKit.jsx';
import { FormDialog } from '../../components/purchaseKit.jsx';
import { MonthField, PayChip, days, monthLabel, thisMonth, today, ymd } from '../../components/payrollKit.jsx';

export default function SalaryPage({ can = () => true }) {
  const { fmt } = useLookups();
  const [runs, setRuns] = useState([]);
  const [run, setRun] = useState(null); // the open run, with payslips
  const [month, setMonth] = useState(thisMonth());
  const [edit, setEdit] = useState(null);
  const [pay, setPay] = useState(null);
  const [ask, setAsk] = useState(null);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const loadRuns = () => api('/api/payroll/runs').then(setRuns).catch((e) => setError(e.message));
  useEffect(() => { loadRuns(); }, []);
  const open = (id) => api(`/api/payroll/runs/${id}`).then(setRun).catch((e) => setError(e.message));
  const act = async (url, body) => {
    setError('');
    try { const r = await api(url, { method: 'POST', body: body ? JSON.stringify(body) : undefined }); setRun(r.payslips ? r : null); loadRuns(); if (r.payslips && r.status === 'DRAFT') open(r.id); return true; } catch (e) { setError(e.message); return false; }
  };
  const confirmAct = (message, url, body) => setAsk({ message, url, body });
  const create = async () => { const ok = await act('/api/payroll/runs', { month }); return ok; };
  const saveSlip = async (ev) => {
    ev.preventDefault();
    try {
      const body = Object.fromEntries(['bonus', 'otherEarnings', 'advanceDeduction', 'otherDeduction'].map((k) => [k, Number(edit[k] || 0)]));
      setRun(await api(`/api/payroll/runs/${run.id}/payslips/${edit.id}`, { method: 'PUT', body: JSON.stringify({ ...body, note: edit.note }) }));
      setEdit(null); loadRuns(); open(run.id);
    } catch (e) { setFormError(e.message); }
  };
  const doPay = async (ev) => {
    ev.preventDefault();
    try { await api(`/api/payroll/runs/${run.id}/pay`, { method: 'POST', body: JSON.stringify(pay) }); setPay(null); loadRuns(); open(run.id); } catch (e) { setFormError(e.message); }
  };

  if (run) {
    const draft = run.status === 'DRAFT';
    const unmarked = (run.warnings || []).filter((w) => w.kind === 'UNMARKED');
    const negative = (run.warnings || []).filter((w) => w.kind === 'NEGATIVE');
    return (
      <Page title={`${t("Salary run")} ${monthLabel(run.month)}`} subtitle={run.number} error={error}
        actions={<Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
          <Button onClick={() => { setRun(null); setError(''); loadRuns(); }}>{t("Back to salary runs")}</Button>
          {draft && can('salary.process') && <Button onClick={() => act(`/api/payroll/runs/${run.id}/recalculate`)}>{t("Recalculate from attendance")}</Button>}
          {draft && can('salary.approve') && <Button variant="contained" onClick={() => confirmAct(t("Approve this salary run? Attendance for the month will be locked."), `/api/payroll/runs/${run.id}/approve`)}>{t("Approve")}</Button>}
          {run.status === 'APPROVED' && can('salary.pay') && <Button variant="contained" onClick={() => { setFormError(''); setPay({ payMethod: 'BANK', paidDate: today() }); }}>{t("Mark as paid")}</Button>}
          {['DRAFT', 'APPROVED'].includes(run.status) && can('salary.process') && <Button color="error" onClick={() => confirmAct(t("Cancel this salary run?"), `/api/payroll/runs/${run.id}/cancel`)}>{t("Cancel run")}</Button>}
        </Stack>}>
        <Stack direction="row" spacing={2} flexWrap="wrap" useFlexGap alignItems="center">
          <PayChip status={run.status} />
          <Kpi label={t("Employees")} value={run.employeeCount} />
          <Kpi label={t("Gross pay")} value={fmt(run.totalGross)} />
          <Kpi label={t("Deductions")} value={fmt(run.totalDeductions)} />
          <Kpi label={t("Net pay")} value={fmt(run.totalNet)} color="success.main" />
        </Stack>
        {run.status === 'PAID' && <Alert severity="success">{t("Paid on {0} by {1}.", [ymd(run.paidDate), run.payMethod === 'CASH' ? t("Cash") : t("Bank transfer")])}</Alert>}
        {negative.length > 0 && <Alert severity="error">{t("Net pay is below zero for: {0}. Lower their deductions before approving.", [negative.map((w) => w.name).join(', ')])}</Alert>}
        {draft && unmarked.length > 0 && <Alert severity="warning">{t("Some days are not marked, and unmarked days are paid as worked: {0}.", [unmarked.map((w) => `${w.name} (${w.days})`).join(', ')])}</Alert>}
        <TableContainer component={Paper}>
          <Table size="small">
            <TableHead><TableRow>
              <TableCell>{t("Employee")}</TableCell><TableCell align="right">{t("Unpaid days")}</TableCell><TableCell align="right">{t("Overtime (hours)")}</TableCell><TableCell align="right">{t("Fixed pay")}</TableCell><TableCell align="right">{t("Overtime pay")}</TableCell>
              <TableCell align="right">{t("Bonus & other")}</TableCell><TableCell align="right">{t("Gross pay")}</TableCell><TableCell align="right">{t("Deductions")}</TableCell><TableCell align="right">{t("Net pay")}</TableCell><TableCell />
            </TableRow></TableHead>
            <TableBody>
              {run.payslips.map((p) => (
                <TableRow key={p.id} hover>
                  <TableCell><b>{p.name}</b><br /><small>{p.code}</small></TableCell>
                  <TableCell align="right">{days(p.absentDays + p.halfDays * 0.5 + p.unpaidLeaveDays)}</TableCell><TableCell align="right">{days(p.overtimeHours)}</TableCell>
                  <TableCell align="right">{fmt(p.basic + p.housing + p.transport + p.otherAllowance)}</TableCell><TableCell align="right">{fmt(p.overtimePay)}</TableCell><TableCell align="right">{fmt(p.bonus + p.otherEarnings)}</TableCell>
                  <TableCell align="right">{fmt(p.gross)}</TableCell><TableCell align="right">{fmt(p.deductions)}</TableCell>
                  <TableCell align="right" sx={{ color: p.negative ? 'error.main' : undefined }}><b>{fmt(p.netPay)}</b></TableCell>
                  <TableCell align="right">{draft && can('salary.process') && <Button size="small" onClick={() => { setFormError(''); setEdit({ ...p }); }}>{t("Adjust")}</Button>}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
        <Dialog open={Boolean(ask)} onClose={() => setAsk(null)}>
          <DialogTitle>{t("Are you sure?")}</DialogTitle>
          <DialogContent><Typography>{ask?.message}</Typography></DialogContent>
          <DialogActions><Button onClick={() => setAsk(null)}>{t("No")}</Button><Button variant="contained" onClick={() => { const a = ask; setAsk(null); act(a.url, a.body); }}>{t("Yes")}</Button></DialogActions>
        </Dialog>
        <FormDialog open={Boolean(edit)} onClose={() => setEdit(null)} onSubmit={saveSlip} title={edit && `${t("Adjust pay")} - ${edit.name}`} error={formError} submitLabel="Save" maxWidth="xs">
          {edit && <Stack spacing={1.75}>
            <Typography variant="body2" color="text.secondary">{t("Absence ({0}) and social security ({1}) come from attendance and the employee's pay.", [fmt(edit.absenceDeduction), fmt(edit.socialSecurity)])}</Typography>
            {[['bonus', 'Bonus'], ['otherEarnings', 'Other earnings'], ['advanceDeduction', 'Advance recovery'], ['otherDeduction', 'Other deduction']].map(([k, label]) => (
              <TextField key={k} size="small" type="number" label={t(label)} value={edit[k]} inputProps={{ min: 0, step: 0.001 }} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })} />
            ))}
            <TextField size="small" label={t("Note")} value={edit.note} onChange={(e) => setEdit({ ...edit, note: e.target.value })} />
          </Stack>}
        </FormDialog>
        <FormDialog open={Boolean(pay)} onClose={() => setPay(null)} onSubmit={doPay} title={t("Mark salary as paid")} error={formError} submitLabel="Mark as paid" maxWidth="xs">
          {pay && <Stack spacing={1.75}>
            <Typography>{t("Net pay to {0} employees: {1}", [run.employeeCount, fmt(run.totalNet)])}</Typography>
            <TextField select size="small" label={t("Paid by")} value={pay.payMethod} onChange={(e) => setPay({ ...pay, payMethod: e.target.value })}><MenuItem value="BANK">{t("Bank transfer")}</MenuItem><MenuItem value="CASH">{t("Cash")}</MenuItem></TextField>
            <TextField size="small" required type="date" label={t("Payment date")} InputLabelProps={{ shrink: true }} value={pay.paidDate} onChange={(e) => setPay({ ...pay, paidDate: e.target.value })} />
          </Stack>}
        </FormDialog>
      </Page>
    );
  }

  return (
    <Page title="Salary Processing" subtitle="Create the monthly run from attendance, adjust it, approve it, then mark it paid." error={error}
      actions={can('salary.process') && <Stack direction="row" spacing={1.5} alignItems="center"><MonthField value={month} onChange={setMonth} label="Salary month" /><Button variant="contained" onClick={create}>{t("Create salary run")}</Button></Stack>}>
      <TableContainer component={Paper}>
        <Table size="small">
          <TableHead><TableRow><TableCell>{t("Run")}</TableCell><TableCell>{t("Month")}</TableCell><TableCell align="right">{t("Employees")}</TableCell><TableCell align="right">{t("Gross pay")}</TableCell><TableCell align="right">{t("Net pay")}</TableCell><TableCell>{t("Status")}</TableCell><TableCell /></TableRow></TableHead>
          <TableBody>
            {runs.map((r) => (
              <TableRow key={r.id} hover sx={{ cursor: 'pointer' }} onClick={() => open(r.id)}>
                <TableCell><b>{r.number}</b></TableCell><TableCell>{monthLabel(r.month)}</TableCell><TableCell align="right">{r.employeeCount}</TableCell><TableCell align="right">{fmt(r.totalGross)}</TableCell><TableCell align="right">{fmt(r.totalNet)}</TableCell>
                <TableCell><PayChip status={r.status} /></TableCell><TableCell align="right"><Button size="small">{t("Open")}</Button></TableCell>
              </TableRow>
            ))}
            {runs.length === 0 && <TableRow><TableCell colSpan={7} align="center" sx={{ py: 3, color: 'text.secondary' }}>{t("No salary runs yet.")}</TableCell></TableRow>}
          </TableBody>
        </Table>
      </TableContainer>
      <Box />
    </Page>
  );
}
