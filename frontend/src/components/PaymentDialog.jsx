import { useEffect, useState } from 'react';
import { Alert, Box, Button, ButtonBase, Chip, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, Stack, TextField, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import { api } from '../api.js';
import { cartTotals, checkSplit, money, PAYMENT_METHODS, redemptionPreview } from '../pricing.js';
import { tint } from '../theme.js';
import { t, payLabel } from '../i18n.js';

const SPLIT = { key: 'split', label: 'Split', color: '#7C3AED' };

export default function PaymentDialog({ total: billTotal, totals, discountPercent, discountAmount, customerId, settings, busy, owing, hasCustomer, onCustomer, onClose, onPay }) {
  const [method, setMethod] = useState('cash');
  const [received, setReceived] = useState('');
  const [reference, setReference] = useState('');
  const methods = [...PAYMENT_METHODS.filter((m) => !owing || m.key !== 'credit'), SPLIT];
  // Split payment: the bill is paid in 2 to 5 parts, each by cash, card or wallet.
  const [parts, setParts] = useState([{ method: 'cash', amount: '', reference: '' }, { method: 'card', amount: '', reference: '' }]);
  const setPart = (i, patch) => setParts((all) => all.map((p, k) => (k === i ? { ...p, ...patch } : p)));
  const [loyalty, setLoyalty] = useState(null); // { points, program } of the customer on this bill
  const [redeem, setRedeem] = useState('');
  useEffect(() => {
    if (!customerId || owing) return undefined;
    let live = true;
    api(`/api/loyalty/customer/${customerId}`).then((l) => live && setLoyalty(l)).catch(() => {});
    return () => { live = false; };
  }, [customerId, owing]);

  // Points come off before tax, like a discount. The server works this out again when it saves the payment.
  const asked = Math.floor(Number(redeem) || 0);
  const canRedeem = Boolean(loyalty?.program && loyalty.points > 0 && customerId && !owing);
  let applied = null;
  let redeemError = '';
  if (canRedeem && asked > 0 && method !== 'credit') {
    try {
      const before = Math.round((totals.subtotal - (totals.promoDiscount || 0) - totals.discount) * 1000) / 1000;
      applied = redemptionPreview(loyalty.program, loyalty.points, asked, before, settings.decimals);
    } catch (e) {
      redeemError = e.message;
    }
  }
  const total = applied
    ? cartTotals([{ unitPrice: totals.subtotal, qty: 1 }], discountPercent, settings.taxPercent, settings.decimals, { promo: totals.promoDiscount || 0, points: applied.amount, amount: discountAmount || 0 }).total
    : billTotal;
  const change = +((Number(received) || 0) - total).toFixed(settings.decimals);
  const quick = [1, 5, 10, 20];
  const needsCustomer = method === 'credit' && !hasCustomer;
  const paidInParts = +parts.reduce((sum, p) => sum + (Number(p.amount) || 0), 0).toFixed(settings.decimals);
  const leftToPay = +(total - paidInParts).toFixed(settings.decimals);
  let splitCheck = null; let splitError = '';
  if (method === 'split') {
    try { splitCheck = checkSplit(total, parts.map((p) => ({ ...p, amount: Number(p.amount) || 0 })), settings.decimals); } catch (e) { splitError = leftToPay > 0 && paidInParts > 0 ? t("{0} still to pay.", [money(leftToPay, settings)]) : e.message; }
  }
  const ready = !busy && !needsCustomer && !redeemError && (method !== 'cash' || (received !== '' && change >= 0)) && (method !== 'split' || Boolean(splitCheck));
  const submit = (print) => {
    if (!ready) return;
    if (method === 'split') onPay({ method, payments: parts.map((p) => ({ method: p.method, amount: Number(p.amount) || 0, reference: p.reference })), print, redeemPoints: applied?.points || 0 });
    else onPay({ method, received: Number(received) || 0, reference, print, redeemPoints: applied?.points || 0 });
  };

  // F9 = Pay & Print, as on the previous billing screen.
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'F9') { e.preventDefault(); submit(true); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <Box component="form" onSubmit={(e) => { e.preventDefault(); submit(true); }}>
        <DialogTitle>
          <Stack direction="row" justifyContent="space-between"><span>{t("Payment")}</span><span>{money(total, settings)}</span></Stack>
        </DialogTitle>
        <DialogContent>
          <Box sx={{ display: 'grid', gridTemplateColumns: `repeat(${methods.length}, 1fr)`, gap: 1, mb: 2 }}>
            {methods.map((m) => (
              <ButtonBase
                key={m.key} onClick={() => setMethod(m.key)} aria-pressed={method === m.key}
                sx={{
                  height: 72, borderRadius: 2, fontWeight: 700, fontSize: 15, border: '2px solid', borderTop: `6px solid ${m.color}`,
                  borderColor: method === m.key ? 'primary.main' : 'var(--line)', borderTopColor: m.color,
                  bgcolor: method === m.key ? tint : 'background.paper',
                }}
              >
                {m.label}
              </ButtonBase>
            ))}
          </Box>

          {canRedeem && method !== 'credit' && (
            <Box sx={{ mb: 2, p: 1.5, borderRadius: 2, bgcolor: tint }}>
              <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" rowGap={1}>
                <TextField
                  size="small" type="number" label={t("Use points (has {0})", [loyalty.points])} value={redeem} sx={{ width: 190, bgcolor: 'background.paper' }}
                  slotProps={{ htmlInput: { min: 0, max: loyalty.points, step: 1, inputMode: 'numeric' } }} onChange={(e) => setRedeem(e.target.value)}
                />
                <Chip clickable label={t("Use all")} onClick={() => setRedeem(String(loyalty.points))} />
                {redeem && <Chip clickable label={t("Clear")} onClick={() => setRedeem('')} />}
                <Typography variant="body2" color="text.secondary">{t("{0} points = {1}", [loyalty.program.redemptionPoints, money(loyalty.program.redemptionAmount, settings)])}</Typography>
              </Stack>
              {redeemError && <Typography variant="body2" color="error" mt={0.5}>{redeemError}</Typography>}
              {applied && <Typography variant="body2" color="success.main" fontWeight={700} mt={0.5}>{t("{0} points give {1} off. New total {2}.", [applied.points, money(applied.amount, settings), money(total, settings)])}</Typography>}
            </Box>
          )}
          {method === 'cash' && (
            <>
              <TextField
                autoFocus fullWidth type="number" label={t("Received amount")} value={received}
                inputProps={{ min: 0, step: 'any', inputMode: 'decimal' }} onChange={(e) => setReceived(e.target.value)}
              />
              <Stack direction="row" spacing={1} mt={1} flexWrap="wrap" useFlexGap>
                <Chip clickable label={t("Exact")} onClick={() => setReceived(String(total))} />
                {quick.map((a) => <Chip key={a} clickable label={money(a, settings)} onClick={() => setReceived(String(a))} />)}
              </Stack>
              <Typography variant="h6" fontWeight={700} mt={2} color={change < 0 ? 'error.main' : 'success.main'}>
                {change < 0 ? t("Amount short") : t("Change to return")}: {money(Math.abs(change), settings)}
              </Typography>
            </>
          )}
          {method === 'split' && (
            <Stack spacing={1.5}>
              {parts.map((p, i) => (
                <Stack key={i} direction="row" spacing={1} alignItems="flex-start">
                  <ToggleButtonGroup exclusive size="small" color="primary" value={p.method} onChange={(_, v) => v && setPart(i, { method: v })} sx={{ flexShrink: 0 }}>
                    {['cash', 'card', 'wallet'].map((k) => <ToggleButton key={k} value={k} sx={{ px: 1.25 }}>{payLabel(k)}</ToggleButton>)}
                  </ToggleButtonGroup>
                  <TextField
                    size="small" type="number" label={t("Amount")} value={p.amount} sx={{ width: 120 }} autoFocus={i === 0}
                    inputProps={{ min: 0, step: 'any', inputMode: 'decimal' }} onChange={(e) => setPart(i, { amount: e.target.value })}
                  />
                  <Chip clickable label={t("Rest")} disabled={leftToPay <= 0 && !(Number(p.amount) > 0)} onClick={() => setPart(i, { amount: String(+((Number(p.amount) || 0) + Math.max(0, leftToPay)).toFixed(settings.decimals)) })} sx={{ mt: 0.5 }} />
                  {p.method !== 'cash' && <TextField size="small" label={t("Reference")} value={p.reference} inputProps={{ maxLength: 120 }} onChange={(e) => setPart(i, { reference: e.target.value })} sx={{ flex: 1, minWidth: 0 }} />}
                  <Box flex={p.method === 'cash' ? 1 : 0} />
                  {parts.length > 2 && <IconButton aria-label={t("Remove")} onClick={() => setParts((all) => all.filter((_, k) => k !== i))}><DeleteOutlineIcon /></IconButton>}
                </Stack>
              ))}
              {parts.length < 5 && <Button size="small" sx={{ alignSelf: 'flex-start' }} onClick={() => setParts((all) => [...all, { method: 'card', amount: '', reference: '' }])}>{t("+ Add part")}</Button>}
              <Typography variant="h6" fontWeight={700} color={splitCheck ? 'success.main' : 'error.main'}>
                {splitCheck ? (splitCheck.change > 0 ? `${t("Change to return")}: ${money(splitCheck.change, settings)}` : t("The parts cover the bill.")) : splitError}
              </Typography>
            </Stack>
          )}
          {['card', 'wallet'].includes(method) && (
            <TextField
              fullWidth label={t("Reference / transaction number (optional)")} value={reference}
              inputProps={{ maxLength: 120 }} onChange={(e) => setReference(e.target.value)}
              helperText={t("Take the {0} on your {1} first, then save.", [money(total, settings), method === 'card' ? t("card machine") : t("{0} app", [t(method)])])}
            />
          )}
          {method === 'credit' && (needsCustomer
            ? <Alert severity="warning" action={<Button onClick={onCustomer}>{t("Add customer")}</Button>}>{t("Credit needs a customer.")}</Alert>
            : <Alert severity="info">{t("The bill is saved as owed. Settle it later from Orders, under Unpaid.")}</Alert>)}
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>{t("Back")}</Button>
          <Button variant="outlined" color="secondary" disabled={!ready} onClick={() => submit(false)}>{t("Save without printing")}</Button>
          <Button type="submit" variant="contained" size="large" disabled={!ready}>{t("Pay & Print (F9)")}</Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
