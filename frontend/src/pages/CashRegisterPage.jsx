import { Fragment, useCallback, useEffect, useState } from 'react';
import {
  Alert, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import { api } from '../api.js';
import { t, payLabel } from '../i18n.js';
import { Page, useLookups } from '../components/stockKit.jsx';

const time = (d) => (d ? new Date(d).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '-');
const MOVE = { IN: 'Pay In', OUT: 'Pay Out', CHECK: 'Spot check' };

// Cash Register & Cash Closing: every cashier's shifts for a day, and the End of Day close (managers).
export default function CashRegisterPage({ can = () => true }) {
  const { fmt } = useLookups();
  const [day, setDay] = useState('');
  const [data, setData] = useState(null);
  const [summary, setSummary] = useState(null);
  const [open, setOpen] = useState(null);
  const [closing, setClosing] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const manager = can('day.close');

  const load = useCallback(() => {
    setError('');
    api(`/api/shifts${day ? `?day=${day}` : ''}`).then((d) => {
      setData(d); if (!day) setDay(d.day);
      if (manager) api(`/api/days/summary?day=${d.day}`).then(setSummary).catch((e) => setError(e.message));
    }).catch((e) => setError(e.message));
  }, [day, manager]);
  useEffect(load, [load]);

  const closeDay = async () => {
    setError('');
    try { await api('/api/days/close', { method: 'POST', body: JSON.stringify({ day, note }) }); setClosing(false); setNote(''); load(); } catch (e) { setError(e.message); setClosing(false); }
  };
  const diffColor = (d) => (d == null ? 'text.secondary' : d === 0 ? 'success.main' : 'error.main');
  const diffText = (d) => (d == null ? '-' : d === 0 ? t("Balanced") : `${d > 0 ? '+' : '−'} ${fmt(Math.abs(d))}`);

  return (
    <Page
      title="Cash Register & Cash Closing" subtitle={manager ? "Every cashier's shifts and the End of Day close." : "Your shifts for the day."} error={error}
      actions={manager && data && !data.closed && <Button variant="contained" onClick={() => setClosing(true)}>{t("End of Day")}</Button>}
    >
      <Stack direction="row" spacing={2} alignItems="center" flexWrap="wrap" useFlexGap>
        <TextField size="small" type="date" label={t("Day")} value={day} onChange={(e) => setDay(e.target.value)} InputLabelProps={{ shrink: true }} sx={{ bgcolor: 'background.paper' }} />
        {data?.closed && <Chip color="success" label={t("Day closed by {0} at {1}", [data.closed.closedByName, time(data.closed.closedAt)])} />}
      </Stack>

      {manager && summary && (
        <Paper sx={{ p: 2 }}>
          <Typography fontWeight={700} mb={1}>{t("Day summary")}</Typography>
          <Stack direction="row" spacing={4} flexWrap="wrap" useFlexGap>
            <div><Typography variant="caption" color="text.secondary">{t("Sales")}</Typography><Typography variant="h6">{fmt(summary.sales)}</Typography></div>
            <div><Typography variant="caption" color="text.secondary">{t("Bills")}</Typography><Typography variant="h6">{summary.bills}</Typography></div>
            <div><Typography variant="caption" color="text.secondary">{t("Discounts")}</Typography><Typography variant="h6">{fmt(summary.discounts)}</Typography></div>
            <div><Typography variant="caption" color="text.secondary">{t("Cash that should be in the drawers")}</Typography><Typography variant="h6">{fmt(summary.expectedCash)}</Typography></div>
            <div><Typography variant="caption" color="text.secondary">{t("Difference")}</Typography><Typography variant="h6" color={diffColor(summary.difference)}>{diffText(summary.difference)}</Typography></div>
          </Stack>
          {summary.byMethod.length > 0 && <Typography variant="body2" mt={1.5}>{summary.byMethod.map((m) => `${t(payLabel(m.key))}: ${fmt(m.amount)} (${m.bills})`).join('  ·  ')}</Typography>}
        </Paper>
      )}

      <TableContainer component={Paper}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>{t("Cashier")}</TableCell><TableCell>{t("Opened")}</TableCell><TableCell>{t("Closed")}</TableCell>
              <TableCell align="right">{t("Opening cash")}</TableCell><TableCell align="right">{t("Cash sales")}</TableCell><TableCell align="right">{t("Expected")}</TableCell>
              <TableCell align="right">{t("Counted")}</TableCell><TableCell align="right">{t("Difference")}</TableCell><TableCell />
            </TableRow>
          </TableHead>
          <TableBody>
            {data?.shifts.length === 0 && <TableRow><TableCell colSpan={9} align="center" sx={{ py: 3, color: 'text.secondary' }}>{t("No shifts on this day.")}</TableCell></TableRow>}
            {data?.shifts.map((s) => (
              <Fragment key={s.id}>
                <TableRow hover>
                  <TableCell><b>{s.userName}</b></TableCell><TableCell>{time(s.openedAt)}</TableCell>
                  <TableCell>{s.status === 'OPEN' ? <Chip size="small" color="warning" label={t("Open")} /> : time(s.closedAt)}</TableCell>
                  <TableCell align="right">{fmt(s.openingCash)}</TableCell><TableCell align="right">{fmt(s.cashSales)}</TableCell><TableCell align="right">{fmt(s.expectedCash)}</TableCell>
                  <TableCell align="right">{s.countedCash == null ? '-' : fmt(s.countedCash)}</TableCell>
                  <TableCell align="right" sx={{ color: diffColor(s.difference), fontWeight: 700 }}>{diffText(s.difference)}</TableCell>
                  <TableCell align="right"><Button size="small" onClick={() => setOpen(open === s.id ? null : s.id)}>{open === s.id ? t("Hide") : t("Details")}</Button></TableCell>
                </TableRow>
                {open === s.id && (
                  <TableRow><TableCell colSpan={9} sx={{ bgcolor: 'action.hover' }}>
                    <Typography variant="body2">{t("Bills: {0}", [s.bills])} · {t("Sales")}: {fmt(s.sales)} · {s.byMethod.map((m) => `${t(payLabel(m.key))} ${fmt(m.amount)}`).join(', ') || '-'}</Typography>
                    {s.closeNote && <Typography variant="body2" mt={0.5}>{t("Note")}: {s.closeNote}</Typography>}
                    {s.movements.length === 0 ? <Typography variant="body2" color="text.secondary" mt={0.5}>{t("No drawer movements.")}</Typography> : s.movements.map((x) => (
                      <Typography key={x.id} variant="body2" mt={0.5}>
                        {time(x.createdAt)} · {t(MOVE[x.type])} {x.type === 'CHECK' ? `${fmt(x.amount)} (${diffText(x.difference)})` : `${x.type === 'IN' ? '+' : '−'} ${fmt(x.amount)}`}
                        {x.reason ? ` · ${x.reason}` : ''}{x.approvedByName ? ` · ${t("approved by {0}", [x.approvedByName])}` : ''}
                      </Typography>
                    ))}
                  </TableCell></TableRow>
                )}
              </Fragment>
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      <Dialog open={closing} onClose={() => setClosing(false)} fullWidth maxWidth="xs">
        <DialogTitle>{t("Close the day?")}</DialogTitle>
        <DialogContent>
          {summary?.open > 0
            ? <Alert severity="warning">{t("{0} shift(s) are still open. Close them first.", [summary.open])}</Alert>
            : <Typography variant="body2" mb={1}>{t("Sales {0} from {1} bills. After closing, this day is final.", [fmt(summary?.sales || 0), summary?.bills || 0])}</Typography>}
          <TextField fullWidth margin="dense" label={t("Note (optional)")} value={note} onChange={(e) => setNote(e.target.value)} inputProps={{ maxLength: 300 }} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setClosing(false)}>{t("Back")}</Button>
          <Button variant="contained" color="error" disabled={summary?.open > 0} onClick={closeDay}>{t("Close day")}</Button>
        </DialogActions>
      </Dialog>
    </Page>
  );
}
