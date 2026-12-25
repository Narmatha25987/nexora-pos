import { useState } from 'react';
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Typography } from '@mui/material';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import MergeIcon from '@mui/icons-material/CallMerge';
import TableGrid from './TableGrid.jsx';
import { api } from '../api.js';
import { t } from '../i18n.js';

// What can be done with a busy table: look at its orders, move the guests to a free table, or merge it with another table.
export default function TableActionsDialog({ from, count, orders, onView, onMoved, onMerged, onClose }) {
  const [moving, setMoving] = useState(false);
  const [merging, setMerging] = useState(false);
  const [into, setInto] = useState(''); // the table picked to merge into, waiting for confirmation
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

  const merge = async () => {
    setBusy(true); setError('');
    try {
      const result = await api('/api/tables/merge', { method: 'POST', body: JSON.stringify({ from, to: into }) });
      onMerged(from, into, result);
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };
  const pickInto = (to, open) => {
    if (to === from) return;
    if (!open.some((o) => !o.payment)) { setError(t("Table {0} has no unpaid order to merge.", [to])); return; }
    setError(''); setInto(to);
  };

  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth={moving || (merging && !into) ? 'sm' : 'xs'}>
      <DialogTitle fontWeight={800}>{moving ? t("Move table {0} to", [from]) : into ? t("Merge table {0} into table {1}?", [from, into]) : merging ? t("Merge table {0} with", [from]) : t("Table {0}", [from])}</DialogTitle>
      <DialogContent>
        {error && <Alert severity="error" sx={{ mb: 1.5 }}>{error}</Alert>}
        {moving ? (
          <>
            <Typography variant="body2" color="text.secondary" mb={1.5}>{t("Choose a free table.")}</Typography>
            <TableGrid count={count} orders={orders} selected={from} onPick={(to, open) => !busy && to !== from && move(to, open)} />
          </>
        ) : into ? (
          <Typography variant="body2">{t("The unpaid items of both tables become one bill on table {0}. This cannot be undone.", [into])}</Typography>
        ) : merging ? (
          <>
            <Typography variant="body2" color="text.secondary" mb={1.5}>{t("Choose the table that keeps the bill.")}</Typography>
            <TableGrid count={count} orders={orders} selected={from} onPick={pickInto} />
          </>
        ) : (
          <Stack spacing={1.5} pt={0.5}>
            <Button variant="contained" size="large" startIcon={<ReceiptLongIcon />} onClick={onView}>{t("View orders")}</Button>
            <Button variant="outlined" size="large" startIcon={<SwapHorizIcon />} onClick={() => setMoving(true)}>{t("Move table")}</Button>
            <Button variant="outlined" size="large" startIcon={<MergeIcon />} onClick={() => setMerging(true)}>{t("Merge tables")}</Button>
          </Stack>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>{t("Close")}</Button>
        {into && <Button variant="contained" onClick={merge} disabled={busy}>{t("Merge tables")}</Button>}
      </DialogActions>
    </Dialog>
  );
}
