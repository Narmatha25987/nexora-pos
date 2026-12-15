import { useEffect, useState } from 'react';
import { Alert, Box, Button, ButtonBase, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField, Typography } from '@mui/material';
import { money, PAYMENT_METHODS } from '../pricing.js';
import { tint } from '../theme.js';

export default function PaymentDialog({ total, settings, busy, owing, hasCustomer, onCustomer, onClose, onPay }) {
  const [method, setMethod] = useState('cash');
  const [received, setReceived] = useState('');
  const [reference, setReference] = useState('');
  const methods = PAYMENT_METHODS.filter((m) => !owing || m.key !== 'credit');
  const change = +((Number(received) || 0) - total).toFixed(settings.decimals);
  const quick = settings.decimals === 3 ? [1, 5, 10, 20] : [100, 200, 500, 2000];
  const needsCustomer = method === 'credit' && !hasCustomer;
  const ready = !busy && !needsCustomer && (method !== 'cash' || (received !== '' && change >= 0));
  const submit = (print) => { if (ready) onPay({ method, received: Number(received) || 0, reference, print }); };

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
          <Stack direction="row" justifyContent="space-between"><span>Payment</span><span>{money(total, settings)}</span></Stack>
        </DialogTitle>
        <DialogContent>
          <Box sx={{ display: 'grid', gridTemplateColumns: `repeat(${methods.length}, 1fr)`, gap: 1, mb: 2 }}>
            {methods.map((m) => (
              <ButtonBase
                key={m.key} onClick={() => setMethod(m.key)} aria-pressed={method === m.key}
                sx={{
                  height: 72, borderRadius: 2, fontWeight: 700, fontSize: 15, border: '2px solid', borderTop: `6px solid ${m.color}`,
                  borderColor: method === m.key ? 'primary.main' : '#E5E7EB', borderTopColor: m.color,
                  bgcolor: method === m.key ? tint : '#fff',
                }}
              >
                {m.label}
              </ButtonBase>
            ))}
          </Box>

          {method === 'cash' && (
            <>
              <TextField
                autoFocus fullWidth type="number" label="Received amount" value={received}
                inputProps={{ min: 0, step: 'any', inputMode: 'decimal' }} onChange={(e) => setReceived(e.target.value)}
              />
              <Stack direction="row" spacing={1} mt={1} flexWrap="wrap" useFlexGap>
                <Chip clickable label="Exact" onClick={() => setReceived(String(total))} />
                {quick.map((a) => <Chip key={a} clickable label={money(a, settings)} onClick={() => setReceived(String(a))} />)}
              </Stack>
              <Typography variant="h6" fontWeight={700} mt={2} color={change < 0 ? 'error.main' : 'success.main'}>
                {change < 0 ? 'Amount short' : 'Change to return'}: {money(Math.abs(change), settings)}
              </Typography>
            </>
          )}
          {['upi', 'card', 'wallet'].includes(method) && (
            <TextField
              fullWidth label="Reference / transaction number (optional)" value={reference}
              inputProps={{ maxLength: 120 }} onChange={(e) => setReference(e.target.value)}
              helperText={`Take the ${money(total, settings)} on your ${method === 'card' ? 'card machine' : `${method} app`} first, then save.`}
            />
          )}
          {method === 'credit' && (needsCustomer
            ? <Alert severity="warning" action={<Button onClick={onCustomer}>Add customer</Button>}>Credit needs a customer.</Alert>
            : <Alert severity="info">The bill is saved as owed. Settle it later from Orders, under Unpaid.</Alert>)}
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>Back</Button>
          <Button variant="outlined" color="secondary" disabled={!ready} onClick={() => submit(false)}>Save without printing</Button>
          <Button type="submit" variant="contained" size="large" disabled={!ready}>Pay & Print (F9)</Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
