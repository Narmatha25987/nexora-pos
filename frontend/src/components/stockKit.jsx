import { useEffect, useState } from 'react';
import { Alert, Autocomplete, Box, Chip, MenuItem, Paper, Stack, TextField, Typography } from '@mui/material';
import { api } from '../api.js';
import { t } from '../i18n.js';
import { money } from '../pricing.js';

export const qty = (n) => Number(n ?? 0).toLocaleString(undefined, { maximumFractionDigits: 3 });
export const when = (d) => (d ? new Date(d).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '-');
export const day = (d) => (d ? new Date(d).toLocaleDateString([], { dateStyle: 'medium' }) : '-');

export function useLookups() {
  const [outlets, setOutlets] = useState([]);
  const [ingredients, setIngredients] = useState([]);
  const [settings, setSettings] = useState({ currencyCode: 'OMR', decimals: 3 });
  useEffect(() => {
    api('/api/outlets').then((o) => setOutlets(o.filter((x) => x.isActive))).catch(() => {});
    api('/api/ingredients').then((i) => setIngredients(i.filter((x) => x.isActive))).catch(() => {});
    api('/api/settings').then(setSettings).catch(() => {});
  }, []);
  return { outlets, ingredients, settings, fmt: (v) => money(v, settings) };
}

export const defaultOutlet = (outlets, user) => (outlets.find((o) => o.id === user?.outletId) || outlets.find((o) => o.isMain) || outlets[0])?.id ?? '';

export function Page({ title, subtitle, actions, error, children }) {
  return (
    <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column', gap: 2, p: { xs: 2, md: 3 }, overflow: 'auto' }}>
      <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" useFlexGap>
        <Box flex={1} minWidth={200}>
          <Typography variant="h5" fontWeight={700} color="secondary">{t(title)}</Typography>
          {subtitle && <Typography variant="body2" color="text.secondary">{t(subtitle)}</Typography>}
        </Box>
        {actions}
      </Stack>
      {error && <Alert severity="error">{error}</Alert>}
      {children}
    </Box>
  );
}

export function OutletSelect({ outlets, value, onChange, all = false, label = 'Outlet', sx }) {
  return (
    <TextField select size="small" label={t(label)} value={value} onChange={(e) => onChange(e.target.value)} sx={{ minWidth: 190, bgcolor: 'background.paper', ...sx }}>
      {all && <MenuItem value="all">{t("All outlets")}</MenuItem>}
      {outlets.map((o) => <MenuItem key={o.id} value={o.id}>{o.name}</MenuItem>)}
    </TextField>
  );
}

export function IngredientPick({ ingredients, value, onChange, label = 'Ingredient', size }) {
  const selected = ingredients.find((i) => i.id === value) || null;
  return (
    <Autocomplete
      size={size} options={ingredients} value={selected} onChange={(_, v) => onChange(v?.id ?? '')}
      getOptionLabel={(i) => `${i.name} (${i.unit})`} isOptionEqualToValue={(a, b) => a.id === b.id}
      renderInput={(p) => <TextField {...p} label={t(label)} required />} sx={{ minWidth: 240 }}
    />
  );
}

export function Kpi({ label, value, color }) {
  return (
    <Paper sx={{ px: 2, py: 1.25, minWidth: 140, borderTop: 3, borderColor: color || 'secondary.main' }}>
      <Typography variant="caption" color="text.secondary">{t(label)}</Typography>
      <Typography variant="h6" fontWeight={700}>{value}</Typography>
    </Paper>
  );
}

const TONE = { OK: 'success', LOW: 'warning', OUT: 'error' };
const LABEL = { OK: 'In stock', LOW: 'Low', OUT: 'Out of stock' };
export const StockChip = ({ status }) => <Chip size="small" color={TONE[status]} variant={status === 'OK' ? 'outlined' : 'filled'} label={t(LABEL[status])} />;

export const REASONS = {
  EXPIRED: 'Expired', SPOILED: 'Spoiled', DAMAGED: 'Damaged', SPILLED: 'Spilled', STAFF_MEAL: 'Staff meal', OTHER: 'Other',
  FOUND: 'Stock found', LOST: 'Stock lost', CORRECTION: 'Correction', OPENING: 'Opening stock',
};
export const TYPES = {
  OPENING: 'Opening stock', PURCHASE: 'Purchase', PURCHASE_RETURN: 'Purchase return', ADJUSTMENT: 'Adjustment', WASTAGE: 'Wastage',
  TRANSFER_IN: 'Transfer in', TRANSFER_OUT: 'Transfer out', COUNT: 'Stock count', CONSUMPTION: 'Used in sales', PRODUCTION: 'Production',
};
