import { useEffect, useState } from 'react';
import { Autocomplete, Box, Button, Chip, IconButton, Stack, TextField } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/DeleteOutline';
import { api } from '../api.js';
import { t } from '../i18n.js';

export function useProducts() {
  const [products, setProducts] = useState([]);
  useEffect(() => { api('/api/products').then((p) => setProducts(p.filter((x) => x.isActive))).catch(() => {}); }, []);
  return products;
}

export const blankProductLine = () => ({ productId: '', qty: '' });
export const productLinesBody = (lines) => lines.filter((l) => l.productId && l.qty !== '').map((l) => ({ productId: l.productId, qty: Number(l.qty) }));

export function ProductLines({ products, lines, onChange, label = 'Quantity', only }) {
  const set = (i, patch) => onChange(lines.map((l, n) => (n === i ? { ...l, ...patch } : l)));
  const options = only ? products.filter((p) => only.includes(p.id)) : products;
  return (
    <Box>
      {lines.map((l, i) => (
        <Stack key={i} direction="row" spacing={1.25} alignItems="center" sx={{ mb: 1.25 }}>
          <Autocomplete
            size="small" options={options} value={products.find((p) => p.id === l.productId) || null} sx={{ minWidth: 260 }}
            getOptionLabel={(p) => p.name} isOptionEqualToValue={(a, b) => a.id === b.id} onChange={(_, v) => set(i, { productId: v?.id ?? '' })}
            renderInput={(p) => <TextField {...p} required label={t("Product")} />}
          />
          <TextField size="small" type="number" required label={t(label)} value={l.qty} inputProps={{ min: 0, step: 'any' }} onChange={(e) => set(i, { qty: e.target.value })} sx={{ width: 140 }} />
          <IconButton aria-label={t("Remove")} disabled={lines.length === 1} onClick={() => onChange(lines.filter((_, n) => n !== i))}><DeleteIcon /></IconButton>
        </Stack>
      ))}
      <Button startIcon={<AddIcon />} onClick={() => onChange([...lines, blankProductLine()])}>{t("Add product")}</Button>
    </Box>
  );
}

const TONE = { OPEN: 'warning', PARTIAL: 'info', FULFILLED: 'success', CANCELLED: 'error', PLANNED: 'warning', COMPLETED: 'success', PENDING: 'warning', PASSED: 'success', FAILED: 'error', DISPATCHED: 'info', RECEIVED: 'success' };
const LABEL = {
  OPEN: 'Not sent yet', PARTIAL: 'Partly sent', FULFILLED: 'Fulfilled', CANCELLED: 'Cancelled', PLANNED: 'Planned', COMPLETED: 'Completed', PENDING: 'Waiting for check', PASSED: 'Passed',
  FAILED: 'Failed', DISPATCHED: 'On the way', RECEIVED: 'Received',
};
export const KChip = ({ status, partial }) => <Chip size="small" color={status === 'PARTIAL' && partial ? 'warning' : TONE[status] || 'default'} label={t(status === 'PARTIAL' && partial ? 'Partly passed' : LABEL[status] || status)} />;
