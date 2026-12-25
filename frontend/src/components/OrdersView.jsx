import { Box, Button, Chip, Paper, Stack, Typography } from '@mui/material';
import { OPEN_STATUSES } from './TableGrid.jsx';
import { amountOwed, describeChange, money, NEXT_STATUS, STATUS_LABEL } from '../pricing.js';
import { t, payLabel } from '../i18n.js';
import OrderProgress from './OrderProgress.jsx';

const ACTION = { NEW: 'Start preparing', IN_PREPARATION: 'Mark ready', READY: 'Complete' };

const FILTERS = {
  Kitchen: (o) => o.status !== 'HELD' && OPEN_STATUSES.includes(o.status),
  Unpaid: amountOwed,
  Held: (o) => o.status === 'HELD',
  Finished: (o) => !OPEN_STATUSES.includes(o.status),
};

export default function OrdersView({ orders, settings, filter, onFilter, onStatus, onRefund, onPrint, onResume, onReorder, onPay, onBill, can = () => true }) {
  const shown = orders.filter(FILTERS[filter]);
  return (
    <>
      <Stack direction="row" spacing={1} mb={1.5}>
        {Object.keys(FILTERS).map((name) => (
          <Chip
            key={name} clickable color={filter === name ? 'primary' : 'default'} onClick={() => onFilter(name)}
            label={`${t(name)} (${orders.filter(FILTERS[name]).length})`} sx={{ height: 40, fontWeight: 700, borderRadius: 5, px: 0.75, border: '1px solid', borderColor: filter === name ? 'primary.main' : 'divider', boxShadow: filter === name ? '0 6px 14px -6px rgba(249,115,22,.55)' : '0 1px 2px rgba(16,24,40,.05)' }}
          />
        ))}
      </Stack>
      {shown.length === 0 && <Typography color="text.secondary" textAlign="center" mt={4}>{t("No orders here.")}</Typography>}
    <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 1.5, alignContent: 'start' }}>
      {shown.map((o) => (
        <Paper key={o.id} sx={{ p: 1.5, pt: 2, position: 'relative', overflow: 'hidden', border: '1px solid', borderColor: 'divider', borderRadius: 3.5, boxShadow: '0 1px 2px rgba(16,24,40,.05), 0 6px 14px -6px rgba(16,24,40,.14)', transition: 'transform .18s ease, box-shadow .22s ease', '&:hover': { transform: 'translateY(-2px)', boxShadow: '0 16px 26px -14px rgba(16,24,40,.35)' }, '&::before': { content: '""', position: 'absolute', left: 0, right: 0, top: 0, height: 4, bgcolor: o.status === 'CANCELLED' ? 'error.main' : o.status === 'COMPLETED' ? 'text.disabled' : o.status === 'READY' ? 'success.main' : 'primary.main' } }}>
          <Stack direction="row" justifyContent="space-between" alignItems="center">
            <Typography fontWeight={700}>#{o.number} · {o.type === 'TAKEAWAY' ? t("Takeaway") : t("Table {0}", [o.tableNo || '-'])}{o.customerName ? ` · ${o.customerName}` : ''}</Typography>
            <Chip size="small" color={o.status === 'CANCELLED' ? 'error' : o.status === 'COMPLETED' ? 'default' : 'primary'} label={t(STATUS_LABEL[o.status])} />
          </Stack>
          <OrderProgress status={o.status} />
          {o.lines.map((l) => (
            <Box key={l.id} mt={1}>
              <Typography fontWeight={700}>{l.name} × {l.qty}</Typography>
              {l.changes.map((c) => (
                <Typography key={c.recipeItemId} variant="body2" color={c.finalQty === 0 ? 'error' : 'text.primary'} sx={{ pl: 1 }}>{describeChange(c)}</Typography>
              ))}
              {l.instructions && <Typography variant="body2" fontStyle="italic" sx={{ pl: 1 }}>“{l.instructions}”</Typography>}
            </Box>
          ))}
          {o.note && <Typography variant="body2" mt={1}>{t("Note:")} {o.note}</Typography>}
          <Typography variant="body2" mt={1} fontWeight={700}>{money(o.totals.total, settings)}{o.payment ? ` · ${o.payment.method === 'credit' ? t("Credit (owed)") : t("Paid by {0}", [payLabel(o.payment.method).toUpperCase()])}` : ''}</Typography>
          {o.payment?.splits && <Typography variant="caption" color="text.secondary">{o.payment.splits.map((p) => `${payLabel(p.method)} ${money(p.amount, settings)}`).join(' + ')}</Typography>}
          {(o.createdByName || o.paidByName) && (
            <Typography variant="caption" color="text.secondary" display="block">
              {o.createdByName ? t("Taken by {0}", [o.createdByName]) : ''}{o.paidByName ? ` · ${t("Billed by {0}", [o.paidByName])}` : ''}{o.discountApprovedBy ? ` · ${t("Discount approved by {0}", [o.discountApprovedBy])}` : ''}
            </Typography>
          )}
          {o.status === 'CANCELLED' && (o.refundReason || o.cancelReason) && (
            <Typography variant="caption" color="error" display="block">{o.refundedAt ? t("Refunded: {0}", [o.refundReason]) : t("Cancelled: {0}", [o.cancelReason])}{(o.refundedByName || o.cancelledByName) ? ` (${o.refundedByName || o.cancelledByName})` : ''}</Typography>
          )}
          <Stack direction="row" spacing={1} mt={1} flexWrap="wrap" useFlexGap>
            {NEXT_STATUS[o.status] && can('orders.status') && <Button variant="contained" onClick={() => onStatus(o, NEXT_STATUS[o.status])}>{t(ACTION[o.status])}</Button>}
            {o.status === 'HELD' ? (
              <>
                {can('orders.create') && <Button variant="contained" onClick={() => onResume(o)}>{t("Resume")}</Button>}
                {can('orders.void') && <Button color="error" onClick={() => onStatus(o, 'CANCELLED')}>{t("Cancel")}</Button>}
              </>
            ) : (
              <>
                {o.status === 'CANCELLED' && o.lines.length > 0 && can('orders.create') && <Button variant="contained" onClick={() => onReorder(o)}>{t("Order again")}</Button>}
                <Button variant="outlined" color="secondary" onClick={() => onPrint(o)}>{t("Print KOT")}</Button>
                {amountOwed(o) && can('orders.pay') && <Button variant="contained" color="secondary" onClick={() => onPay(o)}>{o.payment ? t("Settle") : t("Pay")}</Button>}
                {o.payment && o.status !== 'CANCELLED' && <Button variant="outlined" color="secondary" onClick={() => onBill(o)}>{t("Print bill")}</Button>}
                {o.payment && o.status !== 'CANCELLED' && can('orders.void') && onRefund && <Button color="error" onClick={() => onRefund(o)}>{t("Refund")}</Button>}
              </>
            )}
          </Stack>
        </Paper>
      ))}
    </Box>
    </>
  );
}
