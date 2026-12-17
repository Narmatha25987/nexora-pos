import { useEffect, useMemo, useState } from 'react';
import {
  Alert, Avatar, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, IconButton, MenuItem, Paper,
  Stack, Switch, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import EditIcon from '@mui/icons-material/Edit';
import CategoryIcon from '@mui/icons-material/Category';
import { api } from '../api.js';
import { photoName } from '../components/ProductTile.jsx';
import { money } from '../pricing.js';

const EMPTY = { sku: '', name: '', barcode: '', price: '', categoryId: '', imageUrl: '', isActive: true };

// Photo from the product-images folder (by name), then the optional link, then the first letter.
function Thumb({ product }) {
  const slug = photoName(product.name);
  const sources = [product.imageUrl, ...['jpg', 'jpeg', 'png', 'webp'].map((e) => `/product-images/${slug}.${e}`)].filter(Boolean);
  const [i, setI] = useState(0);
  return (
    <Avatar variant="rounded" src={i < sources.length ? sources[i] : undefined} imgProps={{ onError: () => setI(i + 1) }} sx={{ width: 52, height: 40, bgcolor: '#EEF0F3', color: 'text.secondary', fontWeight: 700 }}>
      {product.name[0]}
    </Avatar>
  );
}

function CategoriesDialog({ onClose, onChanged }) {
  const [rows, setRows] = useState([]);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const load = () => api('/api/categories').then(setRows).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const run = async (fn) => {
    try { setError(''); await fn(); await load(); onChanged(); } catch (e) { setError(e.message); }
  };
  const save = (c, change) => run(() => api(`/api/categories/${c.id}`, { method: 'PUT', body: JSON.stringify({ ...c, ...change }) }));

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>Categories</DialogTitle>
      <DialogContent>
        {error && <Alert severity="error" sx={{ mb: 1.5 }}>{error}</Alert>}
        <Stack direction="row" spacing={1} sx={{ mb: 2, pt: 0.5 }} component="form" onSubmit={(e) => { e.preventDefault(); if (name.trim()) run(async () => { await api('/api/categories', { method: 'POST', body: JSON.stringify({ name }) }); setName(''); }); }}>
          <TextField label="New category" value={name} onChange={(e) => setName(e.target.value)} fullWidth />
          <Button type="submit" variant="contained" startIcon={<AddIcon />}>Add</Button>
        </Stack>
        <Stack spacing={1}>
          {rows.map((c) => (
            <Stack key={c.id} direction="row" spacing={1} alignItems="center">
              <TextField
                defaultValue={c.name} fullWidth size="small" key={`${c.id}-${c.name}`}
                onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== c.name) save(c, { name: v }); else e.target.value = c.name; }}
              />
              <Typography variant="caption" color="text.secondary" sx={{ width: 70 }}>{c.products} items</Typography>
              <FormControlLabel label="Show" control={<Switch checked={c.isActive} onChange={(e) => save(c, { isActive: e.target.checked })} />} />
            </Stack>
          ))}
        </Stack>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1.5 }}>Hidden categories do not appear on the POS screen.</Typography>
      </DialogContent>
      <DialogActions><Button onClick={onClose}>Close</Button></DialogActions>
    </Dialog>
  );
}

export default function ProductsPage() {
  const [rows, setRows] = useState([]);
  const [categories, setCategories] = useState([]);
  const [settings, setSettings] = useState({ currencyCode: 'OMR', decimals: 3 });
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [form, setForm] = useState(null);
  const [showCategories, setShowCategories] = useState(false);
  const [error, setError] = useState('');

  const load = () => Promise.all([api('/api/products'), api('/api/categories'), api('/api/settings')])
    .then(([p, c, s]) => { setRows(p); setCategories(c); setSettings(s); setError(''); })
    .catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const save = async (e) => {
    e.preventDefault();
    try {
      await api(form.id ? `/api/products/${form.id}` : '/api/products', { method: form.id ? 'PUT' : 'POST', body: JSON.stringify(form) });
      setForm(null);
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  const shown = useMemo(() => {
    const term = search.trim().toLowerCase();
    return rows.filter((r) => (!categoryId || r.categoryId === categoryId) && `${r.sku} ${r.name} ${r.barcode}`.toLowerCase().includes(term));
  }, [rows, search, categoryId]);

  return (
    <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column', gap: 1.5, p: 2 }}>
      <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" rowGap={1}>
        <Box flex={1} minWidth={180}>
          <Typography variant="h5" color="secondary">Products</Typography>
          <Typography variant="body2" color="text.secondary">{rows.length} products. Set ingredients for a product in Recipes.</Typography>
        </Box>
        <TextField size="small" placeholder="Search name, code or barcode" value={search} onChange={(e) => setSearch(e.target.value)} sx={{ bgcolor: '#fff', minWidth: 230 }} />
        <TextField select size="small" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} sx={{ bgcolor: '#fff', minWidth: 170 }} slotProps={{ select: { displayEmpty: true } }}>
          <MenuItem value="">All categories</MenuItem>
          {categories.map((c) => <MenuItem key={c.id} value={c.id}>{c.name}</MenuItem>)}
        </TextField>
        <Button variant="outlined" startIcon={<CategoryIcon />} onClick={() => setShowCategories(true)}>Categories</Button>
        <Button variant="contained" startIcon={<AddIcon />} onClick={() => { setError(''); setForm({ ...EMPTY, categoryId: categories.find((c) => c.isActive)?.id || '' }); }}>Add product</Button>
      </Stack>
      {error && !form && <Alert severity="error">{error}</Alert>}

      <TableContainer component={Paper} sx={{ flex: 1 }}>
        <Table stickyHeader size="small">
          <TableHead>
            <TableRow>{['', 'Code', 'Name', 'Category', 'Barcode', 'Price', 'Recipe', 'Status', ''].map((h, i) => <TableCell key={i} align={h === 'Price' ? 'right' : 'left'}>{h}</TableCell>)}</TableRow>
          </TableHead>
          <TableBody>
            {shown.map((r) => (
              <TableRow key={r.id} hover>
                <TableCell width={70}><Thumb product={r} /></TableCell>
                <TableCell>{r.sku}</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>{r.name}</TableCell>
                <TableCell>{r.category}</TableCell>
                <TableCell>{r.barcode || '-'}</TableCell>
                <TableCell align="right">{money(r.price, settings)}</TableCell>
                <TableCell>{r.recipeCount ? `${r.recipeCount} ingredient${r.recipeCount === 1 ? '' : 's'}` : <Typography variant="body2" color="text.secondary">None</Typography>}</TableCell>
                <TableCell><Chip size="small" color={r.isActive ? 'success' : 'default'} label={r.isActive ? 'Active' : 'Hidden'} /></TableCell>
                <TableCell align="right"><IconButton aria-label={`Edit ${r.name}`} onClick={() => { setError(''); setForm({ ...r }); }}><EditIcon /></IconButton></TableCell>
              </TableRow>
            ))}
            {shown.length === 0 && <TableRow><TableCell colSpan={9} align="center" sx={{ py: 4, color: 'text.secondary' }}>No products found.</TableCell></TableRow>}
          </TableBody>
        </Table>
      </TableContainer>

      <Dialog open={Boolean(form)} onClose={() => setForm(null)} fullWidth maxWidth="sm">
        {form && (
          <Box component="form" onSubmit={save}>
            <DialogTitle>{form.id ? 'Edit product' : 'New product'}</DialogTitle>
            <DialogContent>
              {error && <Alert severity="error" sx={{ mb: 1 }}>{error}</Alert>}
              <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5, pt: 1 }}>
                <TextField label="Product name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} sx={{ gridColumn: '1 / -1' }} />
                <TextField label="Product code / SKU" required value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} />
                <TextField select label="Category" required value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })}>
                  {categories.map((c) => <MenuItem key={c.id} value={c.id}>{c.name}{c.isActive ? '' : ' (hidden)'}</MenuItem>)}
                </TextField>
                <TextField label={`Price (${settings.currencyCode})`} type="number" required value={form.price} slotProps={{ htmlInput: { min: 0, step: 'any' } }} onChange={(e) => setForm({ ...form, price: e.target.value })} />
                <TextField label="Barcode" value={form.barcode} onChange={(e) => setForm({ ...form, barcode: e.target.value })} />
                <TextField
                  label="Image link (optional)" value={form.imageUrl} onChange={(e) => setForm({ ...form, imageUrl: e.target.value })} sx={{ gridColumn: '1 / -1' }}
                  helperText={`Leave empty to use the photo product-images/${photoName(form.name || 'product-name')}.jpg`}
                />
                <FormControlLabel sx={{ gridColumn: '1 / -1' }} label="Active (turn off to hide from the POS screen)" control={<Switch checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />} />
              </Box>
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setForm(null)}>Cancel</Button>
              <Button type="submit" variant="contained">Save</Button>
            </DialogActions>
          </Box>
        )}
      </Dialog>
      {showCategories && <CategoriesDialog onClose={() => setShowCategories(false)} onChanged={load} />}
    </Box>
  );
}
