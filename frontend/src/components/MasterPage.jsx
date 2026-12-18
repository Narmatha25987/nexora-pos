import { useEffect, useMemo, useState } from 'react';
import {
  Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, MenuItem, Paper, Stack, Switch,
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { api } from '../api.js';
import { t } from '../i18n.js';

// One list-and-form screen for the simple masters (outlets, units, suppliers, categories).
//   columns: [{ key, label, render?(row), align? }]
//   fields:  [{ key, label, type?: 'text'|'number'|'select'|'switch'|'multiline', options?: [{ value, label }] | (rows) => [...],
//              required?, full?, hint?, show?(form) }]
export default function MasterPage({
  title, subtitle, endpoint, columns, fields, empty, addLabel, editTitle, newTitle, searchKeys = ['name'], canEdit = false,
  toForm = (row) => row, toBody = (form) => form, onSaved, extraActions, filterRow,
}) {
  const [rows, setRows] = useState([]);
  const [search, setSearch] = useState('');
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => api(endpoint).then((r) => { setRows(r); setError(''); }).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api(form.id ? `${endpoint}/${form.id}` : endpoint, { method: form.id ? 'PUT' : 'POST', body: JSON.stringify(toBody(form)) });
      setForm(null);
      await load();
      onSaved?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const term = search.trim().toLowerCase();
  const shown = useMemo(
    () => rows.filter((r) => (!filterRow || filterRow(r)) && (!term || searchKeys.map((k) => String(r[k] ?? '')).join(' ').toLowerCase().includes(term))),
    [rows, term, filterRow],
  );
  const optionsOf = (f) => (typeof f.options === 'function' ? f.options(rows, form) : f.options) || [];

  return (
    <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column', gap: 2, p: { xs: 2, md: 3 } }}>
      <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" useFlexGap>
        <Box flex={1} minWidth={200}>
          <Typography variant="h5" fontWeight={700} color="secondary">{t(title)}</Typography>
          {subtitle && <Typography variant="body2" color="text.secondary">{t(subtitle)}</Typography>}
        </Box>
        <TextField size="small" placeholder={t("Search")} value={search} onChange={(e) => setSearch(e.target.value)} sx={{ bgcolor: 'background.paper' }} />
        {extraActions}
        {canEdit && <Button variant="contained" startIcon={<AddIcon />} onClick={() => { setError(''); setForm({ ...empty }); }}>{t(addLabel)}</Button>}
      </Stack>
      {error && !form && <Alert severity="error">{error}</Alert>}
      <TableContainer component={Paper} sx={{ flex: 1 }}>
        <Table stickyHeader>
          <TableHead>
            <TableRow>
              {columns.map((c) => <TableCell key={c.key} align={c.align}>{t(c.label)}</TableCell>)}
              <TableCell />
            </TableRow>
          </TableHead>
          <TableBody>
            {shown.map((r) => (
              <TableRow key={r.id} hover sx={{ opacity: r.isActive === false ? 0.6 : 1 }}>
                {columns.map((c) => <TableCell key={c.key} align={c.align}>{c.render ? c.render(r, rows) : (r[c.key] === '' || r[c.key] == null ? '-' : r[c.key])}</TableCell>)}
                <TableCell align="right">
                  {canEdit && <Button onClick={() => { setError(''); setForm(toForm(r)); }}>{t("Edit")}</Button>}
                </TableCell>
              </TableRow>
            ))}
            {shown.length === 0 && (
              <TableRow><TableCell colSpan={columns.length + 1} align="center" sx={{ py: 5, color: 'text.secondary' }}>{t("Nothing here yet.")}</TableCell></TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>

      <Dialog open={Boolean(form)} onClose={() => setForm(null)} fullWidth maxWidth="sm">
        {form && (
          <Box component="form" onSubmit={save}>
            <DialogTitle>{form.id ? t(editTitle) : t(newTitle)}</DialogTitle>
            <DialogContent>
              {error && <Alert severity="error" sx={{ mb: 1 }}>{error}</Alert>}
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.5, pt: 1 }}>
                {fields.filter((f) => !f.show || f.show(form)).map((f) => {
                  const span = { gridColumn: f.full ? { xs: 'auto', sm: '1 / -1' } : 'auto' };
                  if (f.type === 'switch') {
                    return (
                      <Box key={f.key} sx={span}>
                        <FormControlLabel label={t(f.label)} control={<Switch checked={Boolean(form[f.key])} disabled={f.disabled?.(form)} onChange={(e) => setForm({ ...form, [f.key]: e.target.checked })} />} />
                        {f.hint && <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: -0.5, ms: 6 }}>{t(f.hint)}</Typography>}
                      </Box>
                    );
                  }
                  return (
                    <TextField
                      key={f.key} sx={span} label={t(f.label)} required={f.required} helperText={f.hint ? t(f.hint) : undefined}
                      select={f.type === 'select'} multiline={f.type === 'multiline'} minRows={f.type === 'multiline' ? 2 : undefined}
                      type={f.type === 'number' ? 'number' : 'text'} value={form[f.key] ?? ''} disabled={f.disabled?.(form)}
                      slotProps={f.type === 'number' ? { htmlInput: { min: f.min ?? 0, step: f.step ?? 'any' } } : undefined}
                      onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                    >
                      {f.type === 'select' && optionsOf(f).map((o) => <MenuItem key={o.value} value={o.value}>{o.raw ? o.label : t(o.label)}</MenuItem>)}
                    </TextField>
                  );
                })}
              </Box>
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setForm(null)}>{t("Cancel")}</Button>
              <Button type="submit" variant="contained" disabled={busy}>{t("Save")}</Button>
            </DialogActions>
          </Box>
        )}
      </Dialog>
    </Box>
  );
}

export const StatusChip = ({ active, on = 'Active', off = 'Inactive' }) => <Chip size="small" color={active ? 'primary' : 'default'} label={active ? t(on) : t(off)} />;
