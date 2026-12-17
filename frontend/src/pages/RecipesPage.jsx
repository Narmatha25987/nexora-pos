import { useEffect, useState } from 'react';
import {
  Alert, Box, Button, IconButton, List, ListItemButton, ListItemText, MenuItem, Paper, Stack, Table, TableBody,
  TableCell, TableContainer, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import { api } from '../api.js';
import { lineCost, recipeRowError } from '../../../shared/costing.js';

const INPUTS = [['standardQty', 'Net qty'], ['yieldPercent', 'Yield %'], ['minQty', 'Min'], ['maxQty', 'Max'], ['stepQty', 'Step'], ['stepPrice', 'Extra price']];

export default function RecipesPage() {
  const [products, setProducts] = useState([]);
  const [ingredients, setIngredients] = useState([]);
  const [selected, setSelected] = useState(null); // product being edited
  const [items, setItems] = useState([]);
  const [dirty, setDirty] = useState(false);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState(null); // { severity, text }

  const fail = (e) => setStatus({ severity: 'error', text: e.message });
  useEffect(() => {
    api('/api/recipes').then(setProducts).catch(fail);
    api('/api/ingredients').then(setIngredients).catch(fail);
  }, []);

  const choose = (p) => {
    if (dirty && !window.confirm('Leave without saving the changes to this recipe?')) return;
    setSelected(p); setItems(p.items); setDirty(false); setStatus(null);
  };
  const change = (next) => { setItems(next); setDirty(true); setStatus(null); };
  const info = (id) => ingredients.find((i) => i.id === id) || { name: '...', unit: '', costPerUnit: 0, sku: '' };

  const save = async () => {
    const bad = items.find((row) => recipeRowError(row));
    if (bad) { setStatus({ severity: 'error', text: `${info(bad.ingredientId).name}: ${recipeRowError(bad)}.` }); return; }
    try {
      await api(`/api/recipes/${selected.id}`, { method: 'PUT', body: JSON.stringify({ items }) });
      const list = await api('/api/recipes');
      setProducts(list);
      const fresh = list.find((p) => p.id === selected.id);
      setSelected(fresh); setItems(fresh.items); setDirty(false);
      setStatus({ severity: 'success', text: 'Recipe saved.' });
    } catch (e) {
      fail(e);
    }
  };

  const total = items.reduce((sum, row) => sum + lineCost(row, info(row.ingredientId).costPerUnit).cost, 0);
  const available = ingredients.filter((i) => i.isActive && !items.some((row) => row.ingredientId === i.id));
  const term = search.trim().toLowerCase();

  return (
    <Box sx={{ height: '100%', display: 'grid', gridTemplateColumns: '260px minmax(0, 1fr)', gridTemplateRows: 'minmax(0, 1fr)', gap: 1.5, p: 1.5 }}>
      <Paper sx={{ display: 'flex', flexDirection: 'column', minHeight: 0 }}>
        <TextField size="small" placeholder="Search products" value={search} onChange={(e) => setSearch(e.target.value)} sx={{ m: 1 }} />
        <List sx={{ overflowY: 'auto', flex: 1 }}>
          {products.filter((p) => p.name.toLowerCase().includes(term)).map((p) => (
            <ListItemButton key={p.id} selected={selected?.id === p.id} onClick={() => choose(p)}>
              <ListItemText primary={p.name} secondary={p.items.length ? `${p.items.length} ingredients` : 'No recipe'} />
            </ListItemButton>
          ))}
        </List>
      </Paper>

      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, minHeight: 0 }}>
        {status && <Alert severity={status.severity}>{status.text}</Alert>}
        {!selected && <Typography color="text.secondary" mt={4} textAlign="center">Choose a product to see or create its recipe.</Typography>}
        {selected && (
          <>
            <Stack direction="row" spacing={2} alignItems="center" flexWrap="wrap" useFlexGap>
              <Box flex={1} minWidth={200}>
                <Typography variant="h5" fontWeight={700} color="secondary">{selected.name}</Typography>
                <Typography variant="body2" color="text.secondary">{selected.sku} · {selected.category}</Typography>
              </Box>
              <Typography>Selling price <b>{selected.price.toFixed(3)}</b></Typography>
              <Typography>Recipe cost <b>{total.toFixed(3)}</b></Typography>
              <Button variant="contained" onClick={save} disabled={!dirty}>Save recipe</Button>
            </Stack>
            <TextField
              select size="small" label="Add ingredient" value="" sx={{ maxWidth: 320, bgcolor: '#fff' }}
              onChange={(e) => change([...items, { ingredientId: Number(e.target.value), standardQty: 0, yieldPercent: 100, minQty: 0, maxQty: 10, stepQty: 10, stepPrice: 0 }])}
            >
              {available.map((i) => <MenuItem key={i.id} value={i.id}>{i.name} ({i.unit})</MenuItem>)}
              {available.length === 0 && <MenuItem disabled value="">No more ingredients</MenuItem>}
            </TextField>
            <TableContainer component={Paper} sx={{ flex: 1 }}>
              <Table stickyHeader size="small">
                <TableHead>
                  <TableRow>
                    {['Ingredient', ...INPUTS.map(([, label]) => label), 'Cost / unit', 'Gross', 'Waste', 'Actual cost', ''].map((h) => (
                      <TableCell key={h} sx={{ fontWeight: 700, px: 0.75 }}>{h}</TableCell>
                    ))}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {items.map((row, index) => {
                    const ing = info(row.ingredientId);
                    const c = lineCost(row, ing.costPerUnit);
                    return (
                      <TableRow key={row.ingredientId}>
                        <TableCell sx={{ px: 0.75 }}><b>{ing.name}</b><br />{ing.sku} · {ing.unit}</TableCell>
                        {INPUTS.map(([key, label]) => (
                          <TableCell key={key} sx={{ px: 0.5 }}>
                            <TextField
                              size="small" type="number" value={row[key]} sx={{ width: 76 }}
                              inputProps={{ min: 0, step: 'any', 'aria-label': `${label} of ${ing.name}` }}
                              onChange={(e) => change(items.map((r, i) => (i === index ? { ...r, [key]: e.target.value === '' ? '' : Number(e.target.value) } : r)))}
                            />
                          </TableCell>
                        ))}
                        <TableCell sx={{ px: 0.75 }}>{ing.costPerUnit}</TableCell>
                        <TableCell sx={{ px: 0.75 }}>{c.gross}</TableCell>
                        <TableCell sx={{ px: 0.75 }}>{c.waste}</TableCell>
                        <TableCell sx={{ px: 0.75 }}>{c.cost.toFixed(3)}</TableCell>
                        <TableCell sx={{ px: 0 }}>
                          <IconButton aria-label={`Remove ${ing.name}`} color="error" onClick={() => change(items.filter((_, i) => i !== index))}><DeleteOutlineIcon /></IconButton>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
            <Typography variant="body2" color="text.secondary">
              Min 0 = the customer can remove it. Net qty 0 = optional add-on. Extra price is charged for each step above the net quantity.
            </Typography>
          </>
        )}
      </Box>
    </Box>
  );
}
