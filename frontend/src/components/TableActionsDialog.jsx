import { useState } from 'react';
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Typography } from '@mui/material';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import TableGrid from './TableGrid.jsx';
import { api } from '../api.js';
import { t } from '../i18n.js';

// What can be done with a busy table: look at its orders, or move the guests to a free table.
export default function TableActionsDialog({ from, count, orders, onView, onMoved, onClose }) {
  const [moving, setMoving] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const move = async (to, open) => {
    if (open.length) { setError(t("Table {0} is busy. Choose a free table.", [to])); return; }
    setBusy(true); setError('');
    try {
      await api('/api/tables/move', { method: 'POST', body: JSON.stringify({ from, to }) });
      onMoved(from, to);
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };

  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth={moving ? 'sm' : 'xs'}>
      <DialogTitle fontWeight={800}>{moving ? t("Move table {0} to", [from]) : t("Table {0}", [from])}</DialogTitle>
      <DialogContent>
        {error && <Alert severity="error" sx={{ mb: 1.5 }}>{error}</Alert>}
        {moving ? (
          <>
            <Typography variant="body2" color="text.secondary" mb={1.5}>{t("Choose a free table.")}</Typography>
            <TableGrid count={count} orders={orders} selected={from} onPick={(to, open) => !busy && to !== from && move(to, open)} />
          </>
        ) : (
          <Stack spacing={1.5} pt={0.5}>
            <Button variant="contained" size="large" startIcon={<ReceiptLongIcon />} onClick={onView}>{t("View orders")}</Button>
            <Button variant="outlined" size="large" startIcon={<SwapHorizIcon />} onClick={() => setMoving(true)}>{t("Move table")}</Button>
          </Stack>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>{t("Close")}</Button>
      </DialogActions>
    </Dialog>
  );
}
