import { useEffect, useState } from 'react';
import {
  Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Paper, Switch,
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography, Stack,
} from '@mui/material';
import { api } from '../api.js';

const EMPTY = { sku: '', name: '', barcode: '', category: '', unit: 'g', purchaseUnit: 'Kg', factor: 1000, purchaseCost: '', supplier: '', isActive: true };
const FIELDS = [
  ['sku', 'Ingredient code / SKU'], ['name', 'Ingredient name'], ['barcode', 'Barcode'], ['category', 'Category'],
  ['unit', 'Ingredient unit (g, ml, Nos)'], ['purchaseUnit', 'Purchase unit (Kg, Litre)'],
  ['factor', 'Conversion factor', 'number'], ['purchaseCost', 'Average cost per purchase unit', 'number'], ['supplier', 'Preferred supplier'],
];

export default function IngredientsPage() {
  const [rows, setRows] = useState([]);
  const [search, setSearch] = useState('');
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');

  const load = () => api('/api/ingredients').then(setRows).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const save = async (e) => {
    e.preventDefault();
    const { id, purchaseCost, ...data } = form;
    try {
      await api(id ? `/api/ingredients/${id}` : '/api/ingredients', {
        method: id ? 'PUT' : 'POST',
        body: JSON.stringify({ ...data, costPerUnit: +((Number(purchaseCost) || 0) / (Number(data.factor) || 1)).toFixed(5) }),
      });
      setForm(null);
      setError('');
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  const term = search.trim().toLowerCase();
  const shown = rows.filter((r) => `${r.sku} ${r.name} ${r.category}`.toLowerCase().includes(term));

  return (
    <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column', gap: 1.5, p: 2 }}>
      <Stack direction="row" spacing={1.5} alignItems="center">
        <Typography variant="h5" fontWeight={700} color="secondary" flex={1}>Ingredients</Typography>
        <TextField size="small" placeholder="Search" value={search} onChange={(e) => setSearch(e.target.value)} sx={{ bgcolor: '#fff' }} />
        <Button variant="contained" onClick={() => { setError(''); setForm(EMPTY); }}>Add ingredient</Button>
      </Stack>
      {error && !form && <Alert severity="error">{error}</Alert>}
      <TableContainer component={Paper} sx={{ flex: 1 }}>
        <Table stickyHeader>
          <TableHead>
            <TableRow>{['Code', 'Name', 'Category', 'Units', 'Cost per unit', 'Supplier', 'Status', ''].map((h) => <TableCell key={h} sx={{ fontWeight: 700 }}>{h}</TableCell>)}</TableRow>
          </TableHead>
          <TableBody>
            {shown.map((r) => (
              <TableRow key={r.id} hover>
                <TableCell>{r.sku}</TableCell>
                <TableCell>{r.name}</TableCell>
                <TableCell>{r.category || '-'}</TableCell>
                <TableCell>{r.purchaseUnit ? `1 ${r.purchaseUnit} = ${r.factor} ${r.unit}` : r.unit}</TableCell>
                <TableCell>{r.costPerUnit} / {r.unit}</TableCell>
                <TableCell>{r.supplier || '-'}</TableCell>
                <TableCell><Chip size="small" color={r.isActive ? 'primary' : 'default'} label={r.isActive ? 'Available' : 'Out of stock'} /></TableCell>
                <TableCell align="right">
                  <Button onClick={() => { setError(''); setForm({ ...r, purchaseCost: +(r.costPerUnit * r.factor).toFixed(3) }); }}>Edit</Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      <Dialog open={Boolean(form)} onClose={() => setForm(null)} fullWidth maxWidth="sm">
        {form && (
          <Box component="form" onSubmit={save}>
            <DialogTitle>{form.id ? 'Edit ingredient' : 'New ingredient'}</DialogTitle>
            <DialogContent>
              {error && <Alert severity="error" sx={{ mb: 1 }}>{error}</Alert>}
              <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5, pt: 1 }}>
                {FIELDS.map(([key, label, type]) => (
                  <TextField
                    key={key} label={label} type={type || 'text'} value={form[key]} required={['sku', 'name', 'unit', 'factor'].includes(key)}
                    inputProps={type ? { min: 0, step: 'any' } : undefined}
                    onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                  />
                ))}
                <FormControlLabel label="Available (turn off when out of stock)" control={<Switch checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />} />
              </Box>
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setForm(null)}>Cancel</Button>
              <Button type="submit" variant="contained">Save</Button>
            </DialogActions>
          </Box>
        )}
      </Dialog>
    </Box>
  );
}
