import { useState } from 'react';
import { Box, Button, Checkbox, Divider, Drawer, IconButton, Stack, TextField, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import RemoveIcon from '@mui/icons-material/Remove';
import CloseIcon from '@mui/icons-material/Close';
import { customize, defaultQuantities, describeChange, money, soldOut } from '../pricing.js';

// Mounted fresh for every product / order line (see key in App.jsx).
export default function CustomizeDrawer({ product, line, settings, onClose, onSave }) {
  const [quantities, setQuantities] = useState({ ...(line?.quantities || {}), ...defaultQuantities(product.recipe) });
  const [instructions, setInstructions] = useState(line?.instructions || '');
  const qtyOf = (r) => quantities[r.id] ?? r.standardQty;
  const set = (r, qty) => setQuantities((q) => ({ ...q, [r.id]: Math.min(r.maxQty, Math.max(r.minQty, +qty.toFixed(3))) }));
  const blocked = soldOut(product.recipe);
  const { changes, unitPrice } = blocked ? { changes: [], unitPrice: product.price }
    : customize(product.price, product.recipe, quantities, settings.decimals);

  return (
    <Drawer anchor="right" open onClose={onClose} PaperProps={{ sx: { width: 'min(460px, 100vw)' } }}>
      <Stack direction="row" alignItems="center" sx={{ p: 2, pb: 1 }}>
        <Box flex={1}>
          <Typography variant="h6" fontWeight={700}>{product.name}</Typography>
          <Typography variant="body2" color="text.secondary">{product.sku} · Base {money(product.price, settings)}</Typography>
        </Box>
        <IconButton aria-label="Close" onClick={onClose}><CloseIcon /></IconButton>
      </Stack>
      <Divider />
      <Box sx={{ flex: 1, overflowY: 'auto', px: 2 }}>
        {product.recipe.map((r) => {
          const qty = qtyOf(r);
          const removable = r.minQty === 0;
          const off = r.available === false;
          const fixed = off || r.minQty === r.maxQty;
          return (
            <Stack key={r.id} direction="row" alignItems="center" spacing={0.5} sx={{ py: 0.75, borderBottom: '1px solid #EFE6DD' }}>
              <Checkbox
                checked={qty > 0} disabled={off || !removable} inputProps={{ 'aria-label': `Include ${r.name}` }}
                onChange={(e) => set(r, e.target.checked ? (r.standardQty || r.stepQty) : 0)}
              />
              <Box flex={1} minWidth={0}>
                <Typography fontWeight={700} sx={{ textDecoration: qty === 0 && r.standardQty > 0 ? 'line-through' : 'none' }}>{r.name}</Typography>
                <Typography variant="caption" color="text.secondary">
                  {r.standardQty > 0 ? `Standard ${r.standardQty} ${r.unit}` : 'Add-on'}
                  {r.stepPrice > 0 ? ` · +${money(r.stepPrice, settings)} per ${r.stepQty} ${r.unit}` : ''}
                  {off ? ' · Out of stock' : fixed ? ' · Fixed' : ''}
                </Typography>
              </Box>
              <IconButton aria-label={`Less ${r.name}`} disabled={fixed || qty <= r.minQty} onClick={() => set(r, qty - r.stepQty)}><RemoveIcon /></IconButton>
              <Typography fontWeight={700} minWidth={60} textAlign="center">{qty} {r.unit}</Typography>
              <IconButton aria-label={`More ${r.name}`} disabled={fixed || qty >= r.maxQty} onClick={() => set(r, qty + r.stepQty)}><AddIcon /></IconButton>
            </Stack>
          );
        })}
        <TextField
          fullWidth multiline minRows={2} margin="normal" label="Special preparation instructions"
          value={instructions} onChange={(e) => setInstructions(e.target.value)} inputProps={{ maxLength: 300 }}
        />
      </Box>
      <Box sx={{ p: 2, borderTop: '1px solid #EFE6DD' }}>
        {changes.length > 0 && <Typography variant="body2" mb={1}>{changes.map(describeChange).join(', ')}</Typography>}
        <Stack direction="row" justifyContent="space-between">
          <Typography variant="body2">Extra charges</Typography>
          <Typography variant="body2">{money(unitPrice - product.price, settings)}</Typography>
        </Stack>
        <Stack direction="row" justifyContent="space-between" mb={1}>
          <Typography variant="h6" fontWeight={700}>Price</Typography>
          <Typography variant="h6" fontWeight={700}>{money(unitPrice, settings)}</Typography>
        </Stack>
        <Stack direction="row" spacing={1}>
          <Button variant="outlined" color="secondary" onClick={() => { setQuantities(defaultQuantities(product.recipe)); setInstructions(''); }}>Reset to default</Button>
          <Button variant="contained" size="large" sx={{ flex: 1 }} disabled={blocked} onClick={() => onSave({ quantities, instructions: instructions.trim() })}>
            {line ? 'Update order' : 'Add to order'}
          </Button>
        </Stack>
      </Box>
    </Drawer>
  );
}
