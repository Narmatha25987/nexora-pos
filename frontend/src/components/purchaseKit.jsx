import { useEffect, useState } from 'react';
import {
  Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, MenuItem, Paper, Stack,
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/DeleteOutline';
import { api } from '../api.js';
import { t } from '../i18n.js';
import { IngredientPick, qty as fmtQty } from './stockKit.jsx';

// Buying is done in purchase units (kg, litre) while stock is kept in the ingredient unit (g, ml).
export const factorOf = (i) => (i?.purchaseUnit ? Number(i.factor) || 1 : 1);
export const unitOf = (i) => i?.purchaseUnit || i?.unit || '';
const r = (n, d = 5) => Math.round(Number(n) * 10 ** d) / 10 ** d;

export const blankLine = () => ({ ingredientId: '', qty: '', cost: '', batchNo: '', expiryDate: '' });
// API line (ingredient units) -> editor line (purchase units)
export const toEditor = (l, ingredients) => {
  const i = ingredients.find((x) => x.id === l.ingredientId); const f = factorOf(i);
  return { ingredientId: l.ingredientId, qty: r(l.qty / f, 3), cost: l.unitCost == null ? '' : r(l.unitCost * f, 4), batchNo: '', expiryDate: '' };
};
// editor line -> API line
export const toApi = (lines, ingredients, { cost = false, batch = false } = {}) => lines.filter((l) => l.ingredientId && l.qty !== '').map((l) => {
  const f = factorOf(ingredients.find((x) => x.id === l.ingredientId));
  return {
    ingredientId: l.ingredientId, qty: r(Number(l.qty) * f, 3),
    ...(cost && l.cost !== '' ? { unitCost: r(Number(l.cost) / f) } : {}),
    ...(batch ? { batchNo: l.batchNo, expiryDate: l.expiryDate || null } : {}),
  };
});

export function LinesEditor({ ingredients, lines, onChange, cost = false, batch = false, label = 'Quantity' }) {
  const set = (i, patch) => onChange(lines.map((l, n) => (n === i ? { ...l, ...patch } : l)));
  return (
    <Box>
      {lines.map((l, i) => {
        const ing = ingredients.find((x) => x.id === l.ingredientId);
        return (
          <Stack key={i} direction="row" spacing={1.25} alignItems="center" flexWrap="wrap" useFlexGap sx={{ mb: 1.25 }}>
            <IngredientPick size="small" ingredients={ingredients} value={l.ingredientId} onChange={(v) => set(i, { ingredientId: v })} />
            <TextField size="small" type="number" required label={`${t(label)}${ing ? ` (${unitOf(ing)})` : ''}`} value={l.qty} inputProps={{ min: 0, step: 'any' }} onChange={(e) => set(i, { qty: e.target.value })} sx={{ width: 150 }} />
            {cost && <TextField size="small" type="number" required label={`${t("Cost")}${ing ? ` / ${unitOf(ing)}` : ''}`} value={l.cost} inputProps={{ min: 0, step: 'any' }} onChange={(e) => set(i, { cost: e.target.value })} sx={{ width: 140 }} />}
            {batch && <TextField size="small" label={t("Batch")} value={l.batchNo} onChange={(e) => set(i, { batchNo: e.target.value })} sx={{ width: 110 }} />}
            {batch && <TextField size="small" type="date" label={t("Expiry date")} value={l.expiryDate} InputLabelProps={{ shrink: true }} onChange={(e) => set(i, { expiryDate: e.target.value })} sx={{ width: 160 }} />}
            <IconButton aria-label={t("Remove")} disabled={lines.length === 1} onClick={() => onChange(lines.filter((_, n) => n !== i))}><DeleteIcon /></IconButton>
          </Stack>
        );
      })}
      <Button startIcon={<AddIcon />} onClick={() => onChange([...lines, blankLine()])}>{t("Add ingredient")}</Button>
    </Box>
  );
}

export function SupplierSelect({ suppliers, value, onChange, disabled, required = true }) {
  return (
    <TextField select size="small" required={required} disabled={disabled} label={t("Supplier")} value={value} onChange={(e) => onChange(e.target.value)} sx={{ minWidth: 220 }}>
      {suppliers.map((s) => <MenuItem key={s.id} value={s.id}>{s.name}</MenuItem>)}
    </TextField>
  );
}

export function useBuying() {
  const [suppliers, setSuppliers] = useState([]);
  useEffect(() => { api('/api/suppliers').then((s) => setSuppliers(s.filter((x) => x.isActive))).catch(() => {}); }, []);
  return { suppliers };
}

const TONE = {
  PENDING: 'warning', APPROVED: 'info', REJECTED: 'error', ORDERED: 'success', DRAFT: 'default', PARTIAL: 'warning', RECEIVED: 'success', CANCELLED: 'error',
  UNPAID: 'warning', PAID: 'success',
};
const LABEL = {
  PENDING: 'Pending', APPROVED: 'Approved', REJECTED: 'Rejected', ORDERED: 'Ordered', DRAFT: 'Draft', PARTIAL: 'Part received', RECEIVED: 'Received', CANCELLED: 'Cancelled',
  UNPAID: 'Unpaid', PAID: 'Paid',
};
export const DocChip = ({ status }) => <Chip size="small" color={TONE[status] || 'default'} variant={status === 'DRAFT' ? 'outlined' : 'filled'} label={t(LABEL[status] || status)} />;

export function LinesTable({ lines, fmt, cost = false, received = false }) {
  return (
    <TableContainer component={Paper} variant="outlined">
      <Table size="small">
        <TableHead><TableRow>
          <TableCell>{t("Ingredient")}</TableCell><TableCell align="right">{t("Quantity")}</TableCell>
          {received && <TableCell align="right">{t("Received")}</TableCell>}
          {cost && <TableCell align="right">{t("Cost")}</TableCell>}{cost && <TableCell align="right">{t("Total")}</TableCell>}
        </TableRow></TableHead>
        <TableBody>
          {lines.map((l, i) => (
            <TableRow key={i}>
              <TableCell>{l.ingredient}{l.batchNo ? ` (${l.batchNo})` : ''}</TableCell>
              <TableCell align="right">{fmtQty(l.qty)} {l.unit}</TableCell>
              {received && <TableCell align="right">{fmtQty(l.receivedQty)} {l.unit}</TableCell>}
              {cost && <TableCell align="right">{fmt(l.unitCost)} / {l.unit}</TableCell>}{cost && <TableCell align="right">{fmt(l.total)}</TableCell>}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

export function DetailDialog({ open, onClose, title, meta, children, actions }) {
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="md">
      <DialogTitle>{title}</DialogTitle>
      <DialogContent>
        <Stack direction="row" spacing={3} flexWrap="wrap" useFlexGap sx={{ mb: 2 }}>
          {(meta || []).filter(([, v]) => v).map(([k, v]) => <Box key={k}><Typography variant="caption" color="text.secondary">{t(k)}</Typography><Typography>{v}</Typography></Box>)}
        </Stack>
        {children}
      </DialogContent>
      <DialogActions>{actions}<Button onClick={onClose}>{t("Close")}</Button></DialogActions>
    </Dialog>
  );
}

export function FormDialog({ open, onClose, onSubmit, title, error, submitLabel, children, maxWidth = 'md' }) {
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth={maxWidth}>
      <Box component="form" onSubmit={onSubmit}>
        <DialogTitle>{title}</DialogTitle>
        <DialogContent>
          {error && <Alert severity="error" sx={{ mb: 1.5 }}>{error}</Alert>}
          <Box sx={{ pt: 1 }}>{children}</Box>
        </DialogContent>
        <DialogActions><Button onClick={onClose}>{t("Cancel")}</Button><Button type="submit" variant="contained">{t(submitLabel)}</Button></DialogActions>
      </Box>
    </Dialog>
  );
}
