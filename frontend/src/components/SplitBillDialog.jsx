import { useState } from 'react';
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import RemoveIcon from '@mui/icons-material/Remove';
import { api } from '../api.js';
import { money } from '../pricing.js';
import { t } from '../i18n.js';

// Pick how many of each item move to a new bill. The server checks the rules again and does the sums.
export default function SplitBillDialog({ order, settings, onDone, onClose }) {
  const [move, setMove] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const blocked = order.discountAmount > 0 || order.couponCode || order.pointsRedeemed > 0;
  const total = order.lines.reduce((sum, l) => sum + l.qty, 0);
  const moving = order.lines.reduce((sum, l) => sum + (move[l.id] || 0), 0);

  const step = (line, by) => setMove((m) => ({ ...m, [line.id]: Math.min(line.qty, Math.max(0, (m[line.id] || 0) + by)) }));
  const split = async () => {
    setBusy(true); setError('');
    try {
      const items = order.lines.filter((l) => move[l.id] > 0).map((l) => ({ lineId: l.id, qty: move[l.id] }));
      onDone(await api(`/api/orders/${order.id}/split`, { method: 'POST', body: JSON.stringify({ items }) }));
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };

  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="xs">
      <DialogTitle fontWeight={800}>{t("Split bill #{0}", [order.number])}</DialogTitle>
      <DialogContent>
        {error && <Alert severity="error" sx={{ mb: 1.5 }}>{error}</Alert>}
        {blocked ? (
          <Alert severity="info">{t("Remove the fixed discount, coupon or loyalty points before splitting this bill.")}</Alert>
        ) : (
          <>
            <Typography variant="body2" color="text.secondary" mb={1.5}>{t("Choose the items for the new bill.")}</Typography>
            <Stack spacing={1}>
              {order.lines.map((l) => (
                <Stack key={l.id} direction="row" alignItems="center" spacing={1}>
                  <Box flexGrow={1}>
                    <Typography fontWeight={700}>{l.name} × {l.qty}</Typography>
                    <Typography variant="caption" color="text.secondary">{money(l.unitPrice, settings)}</Typography>
                  </Box>
                  <IconButton aria-label={`${l.name} -`} disabled={busy || !move[l.id]} onClick={() => step(l, -1)}><RemoveIcon /></IconButton>
                  <Typography fontWeight={800} minWidth={24} textAlign="center">{move[l.id] || 0}</Typography>
                  <IconButton aria-label={`${l.name} +`} disabled={busy || (move[l.id] || 0) >= l.qty || moving >= total - 1} onClick={() => step(l, 1)}><AddIcon /></IconButton>
                </Stack>
              ))}
            </Stack>
          </>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>{t("Close")}</Button>
        {!blocked && <Button variant="contained" onClick={split} disabled={busy || moving === 0}>{t("Split bill")}</Button>}
      </DialogActions>
    </Dialog>
  );
}
