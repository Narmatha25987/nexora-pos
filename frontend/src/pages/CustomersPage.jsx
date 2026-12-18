import { useEffect, useMemo, useState } from 'react';
import {
  Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, Paper, Stack, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import EditIcon from '@mui/icons-material/Edit';
import { api } from '../api.js';
import { money } from '../pricing.js';
import { t, locale } from '../i18n.js';

const when = (d) => (d ? new Date(d).toLocaleDateString(locale(), { day: '2-digit', month: 'short', year: 'numeric' }) : '-');

export default function CustomersPage({ can = () => true }) {
  const canEdit = can('customers.edit');
  const [rows, setRows] = useState([]);
  const [settings, setSettings] = useState({ currencyCode: 'OMR', decimals: 3 });
  const [search, setSearch] = useState('');
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');

  const load = () => Promise.all([api('/api/customers/all'), api('/api/settings')])
    .then(([c, s]) => { setRows(c); setSettings(s); setError(''); }).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const save = async (e) => {
    e.preventDefault();
    try {
      const body = JSON.stringify({ name: form.name, mobile: form.mobile });
      await api(form.id ? `/api/customers/${form.id}` : '/api/customers', { method: form.id ? 'PUT' : 'POST', body });
      setForm(null);
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  const shown = useMemo(() => {
    const term = search.trim().toLowerCase();
    return rows.filter((r) => `${r.name} ${r.mobile}`.toLowerCase().includes(term));
  }, [rows, search]);

  return (
    <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column', gap: 2, p: { xs: 2, md: 3 } }}>
      <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" rowGap={1}>
        <Box flex={1} minWidth={180}>
          <Typography variant="h5" color="secondary">{t("Customers")}</Typography>
          <Typography variant="body2" color="text.secondary">{t("{0} customers. Cashiers can also add one while billing.", [rows.length])}</Typography>
        </Box>
        <TextField size="small" placeholder={t("Search name or mobile")} value={search} onChange={(e) => setSearch(e.target.value)} sx={{ bgcolor: 'background.paper', minWidth: 240 }} />
        {canEdit && <Button variant="contained" startIcon={<AddIcon />} onClick={() => { setError(''); setForm({ name: '', mobile: '' }); }}>{t("Add customer")}</Button>}
      </Stack>
      {error && !form && <Alert severity="error">{error}</Alert>}

      <TableContainer component={Paper} sx={{ flex: 1 }}>
        <Table stickyHeader size="small">
          <TableHead>
            <TableRow>
              <TableCell>{t("Name")}</TableCell><TableCell>{t("Mobile")}</TableCell><TableCell align="right">{t("Bills")}</TableCell><TableCell align="right">{t("Total spent")}</TableCell>
              <TableCell align="right">{t("Credit owing")}</TableCell><TableCell>{t("Last visit")}</TableCell><TableCell />
            </TableRow>
          </TableHead>
          <TableBody>
            {shown.map((r) => (
              <TableRow key={r.id} hover>
                <TableCell sx={{ fontWeight: 600 }}>{r.name}</TableCell>
                <TableCell>{r.mobile}</TableCell>
                <TableCell align="right">{r.bills}</TableCell>
                <TableCell align="right">{money(r.spent, settings)}</TableCell>
                <TableCell align="right" sx={{ color: r.creditOwing ? 'error.main' : 'text.secondary', fontWeight: r.creditOwing ? 700 : 400 }}>{r.creditOwing ? money(r.creditOwing, settings) : '-'}</TableCell>
                <TableCell>{when(r.lastVisit)}</TableCell>
                <TableCell align="right">{canEdit && <IconButton aria-label={t("Edit {0}", [r.name])} onClick={() => { setError(''); setForm({ ...r }); }}><EditIcon /></IconButton>}</TableCell>
              </TableRow>
            ))}
            {shown.length === 0 && <TableRow><TableCell colSpan={7} align="center" sx={{ py: 4, color: 'text.secondary' }}>{t("No customers found.")}</TableCell></TableRow>}
          </TableBody>
        </Table>
      </TableContainer>

      <Dialog open={Boolean(form)} onClose={() => setForm(null)} fullWidth maxWidth="xs">
        {form && (
          <Box component="form" onSubmit={save}>
            <DialogTitle>{form.id ? t("Edit customer") : t("New customer")}</DialogTitle>
            <DialogContent>
              {error && <Alert severity="error" sx={{ mb: 1 }}>{error}</Alert>}
              <Stack spacing={1.5} sx={{ pt: 1 }}>
                <TextField label={t("Name")} required autoFocus value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                <TextField label={t("Mobile number")} required value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value })} helperText={t("8 to 15 digits. Each mobile can be saved once.")} />
              </Stack>
            </DialogContent>
            <DialogActions><Button onClick={() => setForm(null)}>{t("Cancel")}</Button><Button type="submit" variant="contained">{t("Save")}</Button></DialogActions>
          </Box>
        )}
      </Dialog>
    </Box>
  );
}
