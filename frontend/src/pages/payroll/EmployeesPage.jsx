import { useEffect, useMemo, useState } from 'react';
import { Button, FormControlLabel, Grid, MenuItem, Paper, Stack, Switch, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { api } from '../../api.js';
import { t } from '../../i18n.js';
import { Page, useLookups } from '../../components/stockKit.jsx';
import { FormDialog } from '../../components/purchaseKit.jsx';
import { PayChip, ymd } from '../../components/payrollKit.jsx';

const blank = () => ({
  name: '', designation: '', department: '', outletId: '', phone: '', email: '', civilId: '', nationality: '', joinDate: new Date().toISOString().slice(0, 10), leaveDate: '', isActive: true,
  basicSalary: '', housingAllowance: '', transportAllowance: '', otherAllowance: '', socialSecurityPercent: '', payMethod: 'BANK', bankName: '', bankAccount: '',
});

export default function EmployeesPage({ can = () => true }) {
  const { outlets, fmt } = useLookups();
  const [rows, setRows] = useState([]);
  const [search, setSearch] = useState('');
  const [showLeft, setShowLeft] = useState(false);
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const load = () => api('/api/payroll/employees').then(setRows).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);
  const shown = useMemo(() => rows.filter((e) => (showLeft || e.isActive) && `${e.code} ${e.name} ${e.designation}`.toLowerCase().includes(search.toLowerCase())), [rows, search, showLeft]);
  const canEdit = can('employees.edit');
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const edit = (e) => { setFormError(''); setForm({ ...blank(), ...Object.fromEntries(Object.entries(e).map(([k, v]) => [k, v ?? ''])), id: e.id }); };
  const save = async (ev) => {
    ev.preventDefault();
    const { id, code, outlet, fixedPay, ...body } = form;
    const numeric = ['basicSalary', 'housingAllowance', 'transportAllowance', 'otherAllowance', 'socialSecurityPercent'];
    for (const k of numeric) body[k] = Number(body[k] || 0);
    body.outletId = body.outletId === '' ? null : body.outletId;
    body.leaveDate = body.leaveDate || null;
    try {
      await api(id ? `/api/payroll/employees/${id}` : '/api/payroll/employees', { method: id ? 'PUT' : 'POST', body: JSON.stringify(body) });
      setForm(null); load();
    } catch (err) { setFormError(err.message); }
  };
  const withPay = rows.length === 0 || rows[0].basicSalary !== undefined;
  return (
    <Page title="Employee Master" subtitle="Staff records, pay and bank details." error={error}
      actions={canEdit && <Button variant="contained" startIcon={<AddIcon />} onClick={() => { setFormError(''); setForm(blank()); }}>{t("Add employee")}</Button>}>
      <Stack direction="row" spacing={2} alignItems="center" flexWrap="wrap" useFlexGap>
        <TextField size="small" label={t("Search")} value={search} onChange={(e) => setSearch(e.target.value)} sx={{ bgcolor: 'background.paper', width: 260 }} />
        <FormControlLabel control={<Switch checked={showLeft} onChange={(e) => setShowLeft(e.target.checked)} />} label={t("Show employees who left")} />
      </Stack>
      <TableContainer component={Paper}>
        <Table size="small">
          <TableHead><TableRow>
            <TableCell>{t("Code")}</TableCell><TableCell>{t("Name")}</TableCell><TableCell>{t("Designation")}</TableCell><TableCell>{t("Outlet")}</TableCell><TableCell>{t("Joined")}</TableCell>
            {withPay && <TableCell align="right">{t("Monthly pay")}</TableCell>}<TableCell>{t("Status")}</TableCell><TableCell />
          </TableRow></TableHead>
          <TableBody>
            {shown.map((e) => (
              <TableRow key={e.id} hover>
                <TableCell><b>{e.code}</b></TableCell><TableCell>{e.name}</TableCell><TableCell>{e.designation || '-'}</TableCell><TableCell>{e.outlet || '-'}</TableCell><TableCell>{ymd(e.joinDate)}</TableCell>
                {withPay && <TableCell align="right">{fmt(e.fixedPay)}</TableCell>}
                <TableCell><PayChip status={e.isActive ? 'ACTIVE' : 'INACTIVE'} /></TableCell>
                <TableCell align="right">{canEdit && <Button size="small" onClick={() => edit(e)}>{t("Edit")}</Button>}</TableCell>
              </TableRow>
            ))}
            {shown.length === 0 && <TableRow><TableCell colSpan={8} align="center" sx={{ py: 3, color: 'text.secondary' }}>{t("Nothing here yet.")}</TableCell></TableRow>}
          </TableBody>
        </Table>
      </TableContainer>
      <FormDialog open={Boolean(form)} onClose={() => setForm(null)} onSubmit={save} title={form?.id ? `${t("Edit employee")} ${form.code}` : t("Add employee")} error={formError} submitLabel="Save employee">
        {form && <Stack spacing={2}>
          <Typography variant="subtitle2" color="text.secondary">{t("Details")}</Typography>
          <Grid container spacing={1.5}>
            <Grid item xs={12} sm={6}><TextField fullWidth size="small" required label={t("Name")} value={form.name} onChange={set('name')} /></Grid>
            <Grid item xs={12} sm={6}><TextField fullWidth size="small" label={t("Designation")} value={form.designation} onChange={set('designation')} /></Grid>
            <Grid item xs={12} sm={6}><TextField fullWidth size="small" label={t("Department")} value={form.department} onChange={set('department')} /></Grid>
            <Grid item xs={12} sm={6}><TextField select fullWidth size="small" label={t("Outlet")} value={form.outletId} onChange={set('outletId')}><MenuItem value="">{t("Not assigned")}</MenuItem>{outlets.map((o) => <MenuItem key={o.id} value={o.id}>{o.name}</MenuItem>)}</TextField></Grid>
            <Grid item xs={6} sm={3}><TextField fullWidth size="small" required type="date" label={t("Joining date")} InputLabelProps={{ shrink: true }} value={form.joinDate} onChange={set('joinDate')} /></Grid>
            <Grid item xs={6} sm={3}><TextField fullWidth size="small" type="date" label={t("Leaving date")} InputLabelProps={{ shrink: true }} value={form.leaveDate} onChange={set('leaveDate')} /></Grid>
            <Grid item xs={6} sm={3}><TextField fullWidth size="small" label={t("Phone")} value={form.phone} onChange={set('phone')} /></Grid>
            <Grid item xs={6} sm={3}><TextField fullWidth size="small" label={t("Email")} value={form.email} onChange={set('email')} /></Grid>
            <Grid item xs={6} sm={3}><TextField fullWidth size="small" label={t("Civil ID")} value={form.civilId} onChange={set('civilId')} /></Grid>
            <Grid item xs={6} sm={3}><TextField fullWidth size="small" label={t("Nationality")} value={form.nationality} onChange={set('nationality')} /></Grid>
            <Grid item xs={12} sm={6}><FormControlLabel control={<Switch checked={form.isActive} onChange={set('isActive')} />} label={t("Currently employed")} /></Grid>
          </Grid>
          <Typography variant="subtitle2" color="text.secondary">{t("Monthly pay")}</Typography>
          <Grid container spacing={1.5}>
            {[['basicSalary', 'Basic salary', true], ['housingAllowance', 'Housing allowance'], ['transportAllowance', 'Transport allowance'], ['otherAllowance', 'Other allowance'], ['socialSecurityPercent', 'Social security (%)']].map(([k, label, req]) => (
              <Grid item xs={6} sm={4} key={k}><TextField fullWidth size="small" required={req} type="number" label={t(label)} value={form[k]} inputProps={{ min: 0, step: k === 'socialSecurityPercent' ? 0.01 : 0.001 }} onChange={set(k)} /></Grid>
            ))}
            <Grid item xs={6} sm={4}><TextField select fullWidth size="small" label={t("Paid by")} value={form.payMethod} onChange={set('payMethod')}><MenuItem value="BANK">{t("Bank transfer")}</MenuItem><MenuItem value="CASH">{t("Cash")}</MenuItem></TextField></Grid>
            <Grid item xs={6} sm={6}><TextField fullWidth size="small" label={t("Bank name")} value={form.bankName} onChange={set('bankName')} /></Grid>
            <Grid item xs={6} sm={6}><TextField fullWidth size="small" label={t("Account number")} value={form.bankAccount} onChange={set('bankAccount')} /></Grid>
          </Grid>
        </Stack>}
      </FormDialog>
    </Page>
  );
}
