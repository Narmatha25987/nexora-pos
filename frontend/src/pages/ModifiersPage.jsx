import { useEffect, useState } from 'react';
import {
  Alert, Autocomplete, Box, Button, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, IconButton, Paper, Stack, Switch,
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import { api } from '../api.js';
import { t } from '../i18n.js';

const EMPTY = { name: '', required: false, multiple: true, maxSelect: 0, isActive: true, options: [{ name: '', price: '', isActive: true }], productIds: [] };

export default function ModifiersPage({ can = () => true }) {
  const canEdit = can('modifiers.edit');
  const [rows, setRows] = useState([]);
  const [products, setProducts] = useState([]);
  const [search, setSearch] = useState('');
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => Promise.all([api('/api/modifier-groups'), api('/api/products')]).then(([g, p]) => { setRows(g); setProducts(p); setError(''); }).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const setOption = (i, change) => setForm({ ...form, options: form.options.map((o, k) => (k === i ? { ...o, ...change } : o)) });

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const body = { ...form, options: form.options.filter((o) => o.name.trim() || o.id).map((o) => ({ ...o, price: Number(o.price) || 0 })) };
      await api(form.id ? `/api/modifier-groups/${form.id}` : '/api/modifier-groups', { method: form.id ? 'PUT' : 'POST', body: JSON.stringify(body) });
      setForm(null);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!window.confirm(t("Delete this group and its options?"))) return;
    try {
      await api(`/api/modifier-groups/${form.id}`, { method: 'DELETE' });
      setForm(null);
      await load();
    } catch (err) {
      setError(err.message);
    }
  };

  const term = search.trim().toLowerCase();
  const shown = rows.filter((g) => !term || `${g.name} ${g.options.map((o) => o.name).join(' ')}`.toLowerCase().includes(term));
  const chosenProducts = form ? products.filter((p) => form.productIds.includes(p.id)) : [];

  return (
    <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column', gap: 2, p: { xs: 2, md: 3 } }}>
      <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" useFlexGap>
        <Box flex={1} minWidth={200}>
          <Typography variant="h5" fontWeight={700} color="secondary">{t("Modifiers & Add-ons")}</Typography>
          <Typography variant="body2" color="text.secondary">{t("Extras and add-ons with their own price")}</Typography>
        </Box>
        <TextField size="small" placeholder={t("Search")} value={search} onChange={(e) => setSearch(e.target.value)} sx={{ bgcolor: 'background.paper' }} />
        {canEdit && <Button variant="contained" startIcon={<AddIcon />} onClick={() => { setError(''); setForm({ ...EMPTY, options: [{ name: '', price: '', isActive: true }] }); }}>{t("Add group")}</Button>}
      </Stack>
      <Alert severity="info" sx={{ py: 0 }}>{t("Groups are saved and linked to products here. Picking them at the POS comes in a later step.")}</Alert>
      {error && !form && <Alert severity="error">{error}</Alert>}
      <TableContainer component={Paper} sx={{ flex: 1 }}>
        <Table stickyHeader>
          <TableHead>
            <TableRow>{['Group', 'Options', 'Rule', 'Products', 'Status', ''].map((h, i) => <TableCell key={i}>{t(h)}</TableCell>)}</TableRow>
          </TableHead>
          <TableBody>
            {shown.map((g) => (
              <TableRow key={g.id} hover sx={{ opacity: g.isActive ? 1 : 0.6 }}>
                <TableCell><strong>{g.name}</strong></TableCell>
                <TableCell>
                  <Stack direction="row" gap={0.5} flexWrap="wrap">
                    {g.options.map((o) => <Chip key={o.id} size="small" variant="outlined" label={o.price ? `${o.name} +${o.price}` : o.name} sx={{ opacity: o.isActive ? 1 : 0.5 }} />)}
                  </Stack>
                </TableCell>
                <TableCell>{[g.required ? t("Required") : t("Optional"), g.multiple ? (g.maxSelect ? t("up to {0}", [g.maxSelect]) : t("any number")) : t("choose one")].join(' · ')}</TableCell>
                <TableCell>{g.productIds.length}</TableCell>
                <TableCell><Chip size="small" color={g.isActive ? 'primary' : 'default'} label={g.isActive ? t("Active") : t("Inactive")} /></TableCell>
                <TableCell align="right">{canEdit && <Button onClick={() => { setError(''); setForm({ ...g, options: g.options.map((o) => ({ ...o })), productIds: [...g.productIds] }); }}>{t("Edit")}</Button>}</TableCell>
              </TableRow>
            ))}
            {shown.length === 0 && <TableRow><TableCell colSpan={6} align="center" sx={{ py: 5, color: 'text.secondary' }}>{t("Nothing here yet.")}</TableCell></TableRow>}
          </TableBody>
        </Table>
      </TableContainer>

      <Dialog open={Boolean(form)} onClose={() => setForm(null)} fullWidth maxWidth="md">
        {form && (
          <Box component="form" onSubmit={save}>
            <DialogTitle>{form.id ? t("Edit modifier group") : t("New modifier group")}</DialogTitle>
            <DialogContent>
              {error && <Alert severity="error" sx={{ mb: 1 }}>{error}</Alert>}
              <Stack spacing={2} sx={{ pt: 1 }}>
                <TextField label={t("Group name")} required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} helperText={t("Example: Extras, Size, Milk type")} />
                <Stack direction="row" spacing={2} flexWrap="wrap" useFlexGap alignItems="center">
                  <FormControlLabel label={t("Customer must choose")} control={<Switch checked={form.required} onChange={(e) => setForm({ ...form, required: e.target.checked })} />} />
                  <FormControlLabel label={t("More than one option allowed")} control={<Switch checked={form.multiple} onChange={(e) => setForm({ ...form, multiple: e.target.checked })} />} />
                  {form.multiple && (
                    <TextField size="small" type="number" label={t("Most choices (0 = no limit)")} value={form.maxSelect} sx={{ width: 220 }}
                      slotProps={{ htmlInput: { min: 0, max: 50, step: 1 } }} onChange={(e) => setForm({ ...form, maxSelect: e.target.value })} />
                  )}
                  <FormControlLabel label={t("Active")} control={<Switch checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />} />
                </Stack>

                <Box>
                  <Typography fontWeight={700} sx={{ mb: 1 }}>{t("Options")}</Typography>
                  <Stack spacing={1}>
                    {form.options.map((o, i) => (
                      <Stack key={o.id || `n${i}`} direction="row" spacing={1} alignItems="center">
                        <TextField size="small" label={t("Option name")} value={o.name} onChange={(e) => setOption(i, { name: e.target.value })} sx={{ flex: 1 }} />
                        <TextField size="small" type="number" label={t("Extra price")} value={o.price} onChange={(e) => setOption(i, { price: e.target.value })} sx={{ width: 140 }} slotProps={{ htmlInput: { min: 0, step: 'any' } }} />
                        <FormControlLabel label={t("Available")} control={<Checkbox checked={o.isActive} onChange={(e) => setOption(i, { isActive: e.target.checked })} />} />
                        <IconButton aria-label={t("Remove option")} disabled={form.options.length === 1} onClick={() => setForm({ ...form, options: form.options.filter((_, k) => k !== i) })}><DeleteOutlineIcon /></IconButton>
                      </Stack>
                    ))}
                  </Stack>
                  <Button startIcon={<AddIcon />} sx={{ mt: 1 }} onClick={() => setForm({ ...form, options: [...form.options, { name: '', price: '', isActive: true }] })}>{t("Add option")}</Button>
                </Box>

                <Autocomplete
                  multiple options={products} value={chosenProducts} disableCloseOnSelect getOptionLabel={(p) => p.name}
                  isOptionEqualToValue={(a, b) => a.id === b.id} onChange={(_, v) => setForm({ ...form, productIds: v.map((p) => p.id) })}
                  renderInput={(params) => <TextField {...params} label={t("Products that offer this group")} />}
                />
              </Stack>
            </DialogContent>
            <DialogActions>
              {form.id && canEdit && <Button color="error" onClick={remove} sx={{ me: 'auto' }}>{t("Delete group")}</Button>}
              <Button onClick={() => setForm(null)}>{t("Cancel")}</Button>
              <Button type="submit" variant="contained" disabled={busy}>{t("Save")}</Button>
            </DialogActions>
          </Box>
        )}
      </Dialog>
    </Box>
  );
}
