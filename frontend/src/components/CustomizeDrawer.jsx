import { useEffect, useState } from 'react';
import { Box, Button, Checkbox, Chip, Divider, Drawer, IconButton, Stack, TextField, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import RemoveIcon from '@mui/icons-material/Remove';
import CloseIcon from '@mui/icons-material/Close';
import { defaultQuantities, describeChange, money, priceItem, productSoldOut } from '../pricing.js';
import { t } from '../i18n.js';

// Width of the sidebar, followed while it is collapsed or expanded, so the panel can open beside it.
function useSidebarWidth() {
  const [width, setWidth] = useState(() => document.querySelector('nav')?.offsetWidth || 0);
  useEffect(() => {
    const nav = document.querySelector('nav');
    if (!nav) return undefined;
    const observer = new ResizeObserver(() => setWidth(nav.offsetWidth));
    observer.observe(nav);
    return () => observer.disconnect();
  }, []);
  return width;
}

// Mounted fresh for every product / order line (see key in App.jsx).
export default function CustomizeDrawer({ product, line, settings, onClose, onSave }) {
  const [quantities, setQuantities] = useState({ ...(line?.quantities || {}), ...defaultQuantities(product.recipe) });
  const [instructions, setInstructions] = useState(line?.instructions || '');
  const groups = product.modifierGroups || [];
  const [modifierIds, setModifierIds] = useState(line?.modifierIds || []);
  const countIn = (group, ids) => group.options.filter((o) => ids.includes(o.id)).length;
  const missing = groups.find((g) => g.required && countIn(g, modifierIds) === 0);
  const choose = (group, id) => setModifierIds((ids) => {
    if (ids.includes(id)) return ids.filter((x) => x !== id);
    if (!group.multiple) return [...ids.filter((x) => !group.options.some((o) => o.id === x)), id];
    if (group.maxSelect > 0 && countIn(group, ids) >= group.maxSelect) return ids;
    return [...ids, id];
  });
  const qtyOf = (r) => quantities[r.id] ?? r.standardQty;
  const set = (r, qty) => setQuantities((q) => ({ ...q, [r.id]: Math.min(r.maxQty, Math.max(r.minQty, +qty.toFixed(3))) }));
  const left = useSidebarWidth();
  const blocked = productSoldOut(product);
  const { changes, unitPrice } = blocked ? { changes: [], unitPrice: product.price }
    : priceItem(product, quantities, modifierIds, settings.decimals, { strict: false });
  // Only what can be added as extra is listed. Fixed and out-of-stock ingredients stay in the recipe but are not shown.
  const extras = product.recipe.filter((r) => r.available !== false && r.maxQty > r.standardQty);

  // The panel and its shade start after the sidebar, so the sidebar stays visible and usable.
  return (
    <Drawer
      anchor="left" open onClose={onClose} sx={{ left }} disableEnforceFocus
      slotProps={{ backdrop: { sx: { left } } }} PaperProps={{ sx: { left, width: `min(460px, calc(100vw - ${left}px))` } }}
    >
      <Stack direction="row" alignItems="center" sx={{ p: 2, pb: 1 }}>
        <Box flex={1}>
          <Typography variant="h6" fontWeight={700}>{product.name}</Typography>
          <Typography variant="body2" color="text.secondary">{product.sku} {t("· Base")} {money(product.price, settings)}</Typography>
        </Box>
        <IconButton aria-label={t("Close")} onClick={onClose}><CloseIcon /></IconButton>
      </Stack>
      <Divider />
      <Box sx={{ flex: 1, overflowY: 'auto', px: 2 }}>
        {groups.map((g) => (
          <Box key={g.id} role="group" aria-label={g.name} sx={{ py: 1.25, borderBottom: '1px solid var(--line)' }}>
            <Stack direction="row" alignItems="baseline" spacing={1} mb={0.75}>
              <Typography fontWeight={800}>{g.name}</Typography>
              <Typography variant="caption" color={g.required && countIn(g, modifierIds) === 0 ? 'error.main' : 'text.secondary'}>
                {g.required ? t("Required") : t("Optional")} · {!g.multiple ? t("Choose one") : g.maxSelect > 0 ? t("Choose up to {0}", [g.maxSelect]) : t("Choose any")}
              </Typography>
            </Stack>
            <Stack direction="row" flexWrap="wrap" gap={1}>
              {g.options.map((o) => {
                const on = modifierIds.includes(o.id);
                return (
                  <Chip
                    key={o.id} clickable aria-pressed={on} color={on ? 'primary' : 'default'} variant={on ? 'filled' : 'outlined'} onClick={() => choose(g, o.id)}
                    label={`${o.name}${o.price > 0 ? ` +${money(o.price, settings)}` : ''}`} sx={{ height: 40, borderRadius: 5, fontWeight: 700, px: 0.5 }}
                  />
                );
              })}
            </Stack>
          </Box>
        ))}
        {extras.length === 0 && groups.length === 0 && <Typography color="text.secondary" sx={{ py: 2 }}>{t("No extras for this item.")}</Typography>}
        {extras.map((r) => {
          const qty = qtyOf(r);
          const removable = r.minQty === 0;
          return (
            <Stack key={r.id} direction="row" alignItems="center" spacing={0.5} sx={{ py: 0.75, borderBottom: '1px solid var(--line)' }}>
              {/* No tick box for what cannot be removed; the space keeps the names in line. */}
              <Checkbox
                checked={qty > 0} inputProps={{ 'aria-label': t("Include {0}", [r.name]) }} sx={{ visibility: removable ? 'visible' : 'hidden' }}
                onChange={(e) => set(r, e.target.checked ? (r.standardQty || r.stepQty) : 0)}
              />
              <Box flex={1} minWidth={0}>
                <Typography fontWeight={700} sx={{ textDecoration: qty === 0 && r.standardQty > 0 ? 'line-through' : 'none' }}>{r.name}</Typography>
                <Typography variant="caption" color="text.secondary">
                  {r.standardQty > 0 ? t("Standard {0} {1}", [r.standardQty, r.unit]) : t("Add-on")}
                  {r.stepPrice > 0 ? (" " + t("· +{0} per {1} {2}", [money(r.stepPrice, settings), r.stepQty, r.unit])) : ''}
                </Typography>
              </Box>
              <IconButton aria-label={t("Less {0}", [r.name])} disabled={qty <= r.minQty} onClick={() => set(r, qty - r.stepQty)}><RemoveIcon /></IconButton>
              <Typography fontWeight={700} minWidth={60} textAlign="center">{qty} {r.unit}</Typography>
              <IconButton aria-label={t("More {0}", [r.name])} disabled={qty >= r.maxQty} onClick={() => set(r, qty + r.stepQty)}><AddIcon /></IconButton>
            </Stack>
          );
        })}
        <TextField
          fullWidth multiline minRows={2} margin="normal" label={t("Special preparation instructions")}
          value={instructions} onChange={(e) => setInstructions(e.target.value)} inputProps={{ maxLength: 300 }}
        />
      </Box>
      <Box sx={{ p: 2, borderTop: '1px solid var(--line)' }}>
        {changes.length > 0 && <Typography variant="body2" mb={1}>{changes.map(describeChange).join(', ')}</Typography>}
        <Stack direction="row" justifyContent="space-between">
          <Typography variant="body2">{t("Extra charges")}</Typography>
          <Typography variant="body2">{money(unitPrice - product.price, settings)}</Typography>
        </Stack>
        <Stack direction="row" justifyContent="space-between" mb={1}>
          <Typography variant="h6" fontWeight={700}>{t("Price")}</Typography>
          <Typography variant="h6" fontWeight={700}>{money(unitPrice, settings)}</Typography>
        </Stack>
        <Stack direction="row" spacing={1}>
          <Button variant="outlined" color="secondary" onClick={() => { setQuantities(defaultQuantities(product.recipe)); setModifierIds([]); setInstructions(''); }}>{t("Reset to default")}</Button>
          <Button variant="contained" size="large" sx={{ flex: 1 }} disabled={blocked || Boolean(missing)} onClick={() => onSave({ quantities, modifierIds, instructions: instructions.trim() })}>
            {missing ? t("Choose {0}", [missing.name]) : line ? t("Update order") : t("Add to order")}
          </Button>
        </Stack>
      </Box>
    </Drawer>
  );
}
