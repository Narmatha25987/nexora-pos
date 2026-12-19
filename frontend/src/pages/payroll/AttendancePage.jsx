import { useEffect, useMemo, useState } from 'react';
import { Alert, Button, MenuItem, Paper, Stack, Tab, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tabs, TextField } from '@mui/material';
import { api } from '../../api.js';
import { t } from '../../i18n.js';
import { Page } from '../../components/stockKit.jsx';
import { MonthField, days, thisMonth, today } from '../../components/payrollKit.jsx';

const STATUS = { PRESENT: 'Present', ABSENT: 'Absent', LEAVE: 'On leave', HALF_DAY: 'Half day', WEEKLY_OFF: 'Weekly off', HOLIDAY: 'Holiday' };
const LEAVE = { ANNUAL: 'Annual leave', SICK: 'Sick leave', UNPAID: 'Unpaid leave', OTHER: 'Other leave' };
const WITH_OVERTIME = ['PRESENT', 'HALF_DAY', 'WEEKLY_OFF', 'HOLIDAY'];

export default function AttendancePage({ can = () => true }) {
  const [tab, setTab] = useState(0);
  const [date, setDate] = useState(today());
  const [month, setMonth] = useState(thisMonth());
  const [data, setData] = useState(null);
  const [edits, setEdits] = useState({});
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const canMark = can('attendance.mark');
  const viewMonth = tab === 0 ? date.slice(0, 7) : month;
  const load = () => api(`/api/payroll/attendance?month=${viewMonth}`).then(setData).catch((e) => setError(e.message));
  useEffect(() => { setData(null); load(); }, [viewMonth]);
  useEffect(() => { setEdits({}); setNotice(''); }, [date]);

  const rows = useMemo(() => (data?.employees || []).filter((e) => e.isActive || e.records.some((r) => r.date === date)), [data, date]);
  const saved = (e) => e.records.find((r) => r.date === date);
  const current = (e) => {
    const r = saved(e);
    return { status: r?.status || '', leaveType: r?.leaveType || '', overtimeHours: r?.overtimeHours || '', lateMinutes: r?.lateMinutes || '', note: r?.note || '', ...edits[e.id] };
  };
  const change = (id, patch) => setEdits((p) => ({ ...p, [id]: { ...p[id], ...patch } }));
  const markAll = () => rows.forEach((e) => { if (!current(e).status) change(e.id, { status: 'PRESENT' }); });
  const save = async () => {
    setError(''); setNotice('');
    const entries = Object.entries(edits).map(([id, v]) => {
      const e = rows.find((r) => r.id === Number(id));
      const c = current(e);
      return { employeeId: Number(id), status: c.status || 'CLEAR', leaveType: c.leaveType, overtimeHours: Number(c.overtimeHours || 0), lateMinutes: Number(c.lateMinutes || 0), note: c.note };
    }).filter((en) => en.status !== 'CLEAR' || saved(rows.find((r) => r.id === en.employeeId)));
    if (entries.length === 0) { setNotice(t("Nothing to save.")); return; }
    try {
      await api('/api/payroll/attendance', { method: 'POST', body: JSON.stringify({ date, entries }) });
      setEdits({}); setNotice(t("Attendance saved.")); load();
    } catch (err) { setError(err.message); }
  };

  const dayTab = (
    <>
      <Stack direction="row" spacing={2} alignItems="center" flexWrap="wrap" useFlexGap>
        <TextField size="small" type="date" label={t("Date")} value={date} onChange={(e) => e.target.value && setDate(e.target.value)} InputLabelProps={{ shrink: true }} inputProps={{ max: today() }} sx={{ bgcolor: 'background.paper', width: 190 }} />
        {canMark && !data?.locked && <Button onClick={markAll}>{t("Mark everyone present")}</Button>}
        {canMark && !data?.locked && <Button variant="contained" onClick={save} disabled={Object.keys(edits).length === 0}>{t("Save attendance")}</Button>}
      </Stack>
      {data?.locked && <Alert severity="info">{t("Salary for this month is approved, so attendance is locked.")}</Alert>}
      {notice && <Alert severity="success" onClose={() => setNotice('')}>{notice}</Alert>}
      <TableContainer component={Paper}>
        <Table size="small">
          <TableHead><TableRow><TableCell>{t("Employee")}</TableCell><TableCell sx={{ width: 170 }}>{t("Status")}</TableCell><TableCell sx={{ width: 170 }}>{t("Leave type")}</TableCell><TableCell sx={{ width: 120 }}>{t("Overtime (hours)")}</TableCell><TableCell sx={{ width: 120 }}>{t("Late (minutes)")}</TableCell><TableCell>{t("Note")}</TableCell></TableRow></TableHead>
          <TableBody>
            {rows.map((e) => {
              const c = current(e);
              const off = !canMark || data?.locked;
              return (
                <TableRow key={e.id} hover>
                  <TableCell><b>{e.name}</b><br /><small>{e.code}</small></TableCell>
                  <TableCell><TextField select fullWidth size="small" disabled={off} value={c.status} onChange={(ev) => change(e.id, { status: ev.target.value })} SelectProps={{ displayEmpty: true }}>
                    <MenuItem value="">{t("Not marked")}</MenuItem>{Object.entries(STATUS).map(([k, v]) => <MenuItem key={k} value={k}>{t(v)}</MenuItem>)}
                  </TextField></TableCell>
                  <TableCell>{c.status === 'LEAVE' && <TextField select fullWidth size="small" required disabled={off} value={c.leaveType} onChange={(ev) => change(e.id, { leaveType: ev.target.value })}>
                    {Object.entries(LEAVE).map(([k, v]) => <MenuItem key={k} value={k}>{t(v)}</MenuItem>)}
                  </TextField>}</TableCell>
                  <TableCell>{WITH_OVERTIME.includes(c.status) && <TextField fullWidth size="small" type="number" disabled={off} value={c.overtimeHours} inputProps={{ min: 0, max: 16, step: 0.25 }} onChange={(ev) => change(e.id, { overtimeHours: ev.target.value })} />}</TableCell>
                  <TableCell>{['PRESENT', 'HALF_DAY'].includes(c.status) && <TextField fullWidth size="small" type="number" disabled={off} value={c.lateMinutes} inputProps={{ min: 0, max: 600 }} onChange={(ev) => change(e.id, { lateMinutes: ev.target.value })} />}</TableCell>
                  <TableCell><TextField fullWidth size="small" disabled={off} value={c.note} onChange={(ev) => change(e.id, { note: ev.target.value })} /></TableCell>
                </TableRow>
              );
            })}
            {rows.length === 0 && <TableRow><TableCell colSpan={6} align="center" sx={{ py: 3, color: 'text.secondary' }}>{t("No employees for this date.")}</TableCell></TableRow>}
          </TableBody>
        </Table>
      </TableContainer>
    </>
  );

  const monthTab = (
    <>
      <MonthField value={month} onChange={setMonth} />
      <TableContainer component={Paper}>
        <Table size="small">
          <TableHead><TableRow>
            <TableCell>{t("Employee")}</TableCell>{['Present', 'Absent', 'Half days', 'Paid leave', 'Unpaid leave', 'Weekly off', 'Holidays', 'Overtime (hours)', 'Days marked'].map((h) => <TableCell key={h} align="right">{t(h)}</TableCell>)}
          </TableRow></TableHead>
          <TableBody>
            {(data?.employees || []).map((e) => (
              <TableRow key={e.id} hover>
                <TableCell><b>{e.name}</b><br /><small>{e.code}</small></TableCell>
                {[e.summary.present, e.summary.absent, e.summary.halfDays, e.summary.paidLeave, e.summary.unpaidLeave, e.summary.weeklyOff, e.summary.holidays, e.summary.overtimeHours, e.summary.marked].map((v, i) => <TableCell key={i} align="right">{days(v)}</TableCell>)}
              </TableRow>
            ))}
            {(data?.employees || []).length === 0 && <TableRow><TableCell colSpan={10} align="center" sx={{ py: 3, color: 'text.secondary' }}>{t("Nothing here yet.")}</TableCell></TableRow>}
          </TableBody>
        </Table>
      </TableContainer>
    </>
  );

  return (
    <Page title="Attendance & Leave" subtitle="Mark each day. Days nobody marks are paid as worked." error={error}>
      <Tabs value={tab} onChange={(_, v) => { setTab(v); setError(''); }}><Tab label={t("Daily attendance")} /><Tab label={t("Monthly summary")} /></Tabs>
      {tab === 0 ? dayTab : monthTab}
    </Page>
  );
}
