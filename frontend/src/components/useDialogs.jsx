import { useCallback, useRef, useState } from 'react';
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField, Typography } from '@mui/material';
import { api } from '../api.js';
import { t } from '../i18n.js';
import SecretField from './SecretField.jsx';

/**
 * Manager approval for a discount, void or refund.
 *   const [approve, approvalDialog] = useApproval(can);
 *   const token = await approve('discount', 'Give a 10% discount');   // string token, null for a manager, undefined when cancelled
 * A manager (who may pay cash out) needs no PIN: the answer is null at once.
 */
export function useApproval(can) {
  const [ask, setAsk] = useState(null); // { action, why, resolve }
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const approve = useCallback((action, why) => new Promise((resolve) => {
    if (can('drawer.payout')) { resolve(null); return; }
    setPin(''); setError(''); setAsk({ action, why, resolve });
  }), [can]);
  const close = (value) => { ask?.resolve(value); setAsk(null); };
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const r = await api('/api/approvals', { method: 'POST', body: JSON.stringify({ action: ask.action, pin }) });
      close(r.token);
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  };
  const node = (
    <Dialog open={Boolean(ask)} onClose={() => close(undefined)} fullWidth maxWidth="xs">
      <Box component="form" onSubmit={submit}>
        <DialogTitle>{t("Manager approval needed")}</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" mb={1}>{ask?.why} {t("Ask a manager to type their PIN.")}</Typography>
          {error && <Alert severity="error" sx={{ mb: 1 }}>{error}</Alert>}
          <SecretField
            autoFocus fullWidth margin="dense" label={t("Manager PIN")} value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))} inputProps={{ inputMode: 'numeric', autoComplete: 'off' }}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => close(undefined)}>{t("Cancel")}</Button>
          <Button type="submit" variant="contained" disabled={busy || pin.length < 4}>{t("Approve")}</Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
  return [approve, node];
}

/**
 * A nicer window instead of window.confirm.
 *   const [ask, askDialog] = useAsk();
 *   if (await ask({ title, message, confirmLabel, danger: true })) ...        // true / false
 *   const reason = await ask({ title, reasonLabel: 'Reason' });                // the typed reason, or false when cancelled
 */
export function useAsk() {
  const [state, setState] = useState(null);
  const [reason, setReason] = useState('');
  const resolver = useRef(null);
  const ask = useCallback((options) => new Promise((resolve) => {
    resolver.current = resolve; setReason(''); setState(options);
  }), []);
  const close = (value) => { resolver.current?.(value); resolver.current = null; setState(null); };
  const needReason = Boolean(state?.reasonLabel);
  const node = (
    <Dialog open={Boolean(state)} onClose={() => close(false)} fullWidth maxWidth="xs">
      <Box component="form" onSubmit={(e) => { e.preventDefault(); if (!needReason || reason.trim()) close(needReason ? reason.trim() : true); }}>
        <DialogTitle>{state?.title}</DialogTitle>
        <DialogContent>
          {state?.message && <Typography mb={needReason ? 1.5 : 0}>{state.message}</Typography>}
          {needReason && (
            <TextField autoFocus fullWidth margin="dense" label={state.reasonLabel} value={reason} onChange={(e) => setReason(e.target.value)} inputProps={{ maxLength: 200 }} />
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => close(false)}>{state?.cancelLabel || t("Back")}</Button>
          <Button type="submit" variant="contained" color={state?.danger ? 'error' : 'primary'} disabled={needReason && !reason.trim()}>{state?.confirmLabel || t("OK")}</Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
  return [ask, node];
}

// The server says this when an approval is missing or has run out (it lasts 30 minutes).
export const needsApproval = (error) => /Manager approval needed/i.test(error?.message || '');
