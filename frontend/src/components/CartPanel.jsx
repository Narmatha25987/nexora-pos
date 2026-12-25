import { Box, Button, Chip, Divider, IconButton, Paper, Stack, TextField, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import RemoveIcon from '@mui/icons-material/Remove';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import EditIcon from '@mui/icons-material/Edit';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import PersonIcon from '@mui/icons-material/Person';
import LocalOfferOutlinedIcon from '@mui/icons-material/LocalOfferOutlined';
import { describeChange, money, STATUS_LABEL } from '../pricing.js';
import { alpha } from '@mui/material/styles';
import { tint } from '../theme.js';
import { t, payLabel } from '../i18n.js';

function Row({ label, value, strong }) {
  return (
    <Stack direction="row" justifyContent="space-between" sx={strong ? { mt: 0.5, px: 1.25, py: 0.5, borderRadius: 2.5, bgcolor: tint, border: '1px solid', borderColor: 'divider' } : undefined}>
      <Typography variant={strong ? 'h6' : 'body2'} fontWeight={strong ? 700 : 400}>{label}</Typography>
      <Typography variant={strong ? 'h6' : 'body2'} fontWeight={strong ? 700 : 500}>{value}</Typography>
    </Stack>
  );
}

export default function CartPanel({
  lines, totals, settings, discountPercent, discountAmount, discountReason, note, sent, orderType, tableNo, customer, heldCount, busy,
  offers, couponCode, onCoupon, onType, onTable, onCustomer, onQty, onEdit, onRemove, onHold, onHeld, onPay, canPay = true, onBill, amending, onChangeOrder, onDiscardChanges,
}) {
  const locked = Boolean(sent);
  return (
    <Paper sx={{ display: 'flex', flexDirection: 'column', minHeight: 0, p: 1.5, pt: 2, position: 'relative', overflow: 'hidden', borderRadius: 4, border: '1px solid', borderColor: 'divider', boxShadow: '0 1px 2px rgba(16,24,40,.05), 0 12px 28px -14px rgba(16,24,40,.28)', '&::before': { content: '""', position: 'absolute', left: 0, right: 0, top: 0, height: 5, backgroundImage: (theme) => `linear-gradient(90deg, ${theme.palette.primary.dark}, ${theme.palette.primary.main}, ${theme.palette.primary.light})` } }}>
      <Stack direction="row" alignItems="center" justifyContent="space-between">
        <Typography variant="h6" fontWeight={700} color="secondary">{sent ? t("Order #{0}", [sent.number]) : amending ? t("Changing #{0}", [amending.number]) : t("Current Order")}</Typography>
        {sent && <Chip color={sent.status === 'CANCELLED' ? 'error' : 'primary'} label={t("KOT: {0}", [t(STATUS_LABEL[sent.status])])} />}
      </Stack>
      <Stack direction="row" spacing={1} mt={1}>
        <ToggleButtonGroup exclusive size="small" color="primary" value={orderType} disabled={locked} onChange={(e, v) => v && onType(v)}>
          <ToggleButton value="DINE_IN" sx={{ whiteSpace: 'nowrap' }}>{t("Dine in")}</ToggleButton>
          <ToggleButton value="TAKEAWAY">{t("Takeaway")}</ToggleButton>
        </ToggleButtonGroup>
        {orderType === 'DINE_IN' && (
          <Button variant={tableNo ? 'contained' : 'outlined'} disabled={locked} onClick={onTable} sx={{ flex: 1 }}>
            {tableNo ? t("Table {0}", [tableNo]) : t("Select table")}
          </Button>
        )}
      </Stack>
      <Stack direction="row" spacing={1} mt={1}>
        <Button variant="outlined" color="secondary" startIcon={<PersonIcon />} disabled={locked} onClick={onCustomer} sx={{ flex: 1, justifyContent: 'flex-start', minWidth: 0 }}>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {customer ? customer.name : t("Add customer")}{!locked && customer?.loyaltyPoints > 0 ? (" " + t("· {0} pts", [customer.loyaltyPoints])) : ''}
          </span>
        </Button>
        <Button variant={couponCode ? 'contained' : 'outlined'} color="secondary" startIcon={<LocalOfferOutlinedIcon />} disabled={locked} onClick={onCoupon} sx={{ whiteSpace: 'nowrap' }}>
          {couponCode || t("Coupon")}
        </Button>
      </Stack>
      <Divider sx={{ my: 1 }} />
      <Box sx={{ flex: 1, overflowY: 'auto', minHeight: 80 }}>
        {lines.length === 0 && <Typography color="text.secondary" textAlign="center" mt={4}>{t("Tap a product or scan a barcode.")}</Typography>}
        {lines.map((l) => (
          <Box key={l.key} sx={{ py: 1, borderBottom: '1px solid var(--line)' }}>
            <Stack direction="row" justifyContent="space-between" spacing={1}>
              <Typography fontWeight={700}>{l.name}{l.isFree && <Chip size="small" color="success" label={t("FREE")} sx={{ ml: 1 }} />}</Typography>
              <Typography fontWeight={700} noWrap flexShrink={0}>{money(l.unitPrice * l.qty, settings)}</Typography>
            </Stack>
            <Typography variant="caption" color="text.secondary">{l.qty} × {money(l.unitPrice, settings)}</Typography>
            {(l.changes.length > 0 || l.instructions) && <Chip size="small" color="primary" variant="outlined" label={t("Customized")} sx={{ ml: 1 }} />}
            {l.changes.map((c) => (
              <Typography key={c.recipeItemId} variant="body2" color={c.finalQty === 0 ? 'error' : 'text.primary'} sx={{ pl: 1 }}>
                {describeChange(c)}{c.charge > 0 ? ` (+${money(c.charge, settings)})` : ''}
              </Typography>
            ))}
            {l.instructions && <Typography variant="body2" fontStyle="italic" sx={{ pl: 1 }}>“{l.instructions}”</Typography>}
            {discountPercent > 0 && (
              <Typography variant="body2" color="success.main" sx={{ pl: 1 }}>
                {t("Discount")} {discountPercent}%: − {money((l.unitPrice * l.qty * discountPercent) / 100, settings)}
              </Typography>
            )}
            {!locked && (
              <Stack direction="row" alignItems="center" spacing={0.5}>
                <IconButton aria-label={t("Less {0}", [l.name])} onClick={() => onQty(l.key, -1)}><RemoveIcon /></IconButton>
                <Typography fontWeight={700} minWidth={24} textAlign="center">{l.qty}</Typography>
                <IconButton aria-label={t("More {0}", [l.name])} onClick={() => onQty(l.key, 1)}><AddIcon /></IconButton>
                <Box flex={1} />
                {l.customizable && <Button size="small" startIcon={<EditIcon />} onClick={() => onEdit(l)}>{t("Edit")}</Button>}
                <IconButton aria-label={t("Remove {0}", [l.name])} color="error" onClick={() => onRemove(l.key)}><DeleteOutlineIcon /></IconButton>
              </Stack>
            )}
          </Box>
        ))}
      </Box>
      {(offers?.freeItems || []).map((f) => (
        <Typography key={`${f.productId}-${f.title}`} variant="body2" color="success.main" fontWeight={700}>{t("FREE:")} {f.qty} × {f.name} ({f.title})</Typography>
      ))}
      {note && <Typography variant="body2" sx={{ bgcolor: tint, p: 1, borderRadius: 1, mb: 1 }}>{t("Note:")} {note}</Typography>}
      <Divider sx={{ mb: 1 }} />
      <Row label={t("Subtotal")} value={money(totals.subtotal, settings)} />
      {totals.promoDiscount > 0 && <Row label={t("Offers{0}", [offers?.applied?.length ? ` (${offers.applied.filter((a) => a.amount > 0).map((a) => a.title).join(', ')})` : ''])} value={`- ${money(totals.promoDiscount, settings)}`} />}
      <Row label={t("Discount{0}", [discountPercent ? ` (${discountReason || `${discountPercent}%`})` : ''])} value={money(totals.discount, settings)} />
      {totals.pointsDiscount > 0 && <Row label={t("Loyalty points ({0} pts)", [sent?.pointsRedeemed])} value={`- ${money(totals.pointsDiscount, settings)}`} />}
      <Row label={`${settings.taxName} (${settings.taxPercent}%)`} value={money(totals.tax, settings)} />
      <Row label={t("Total")} value={money(totals.total, settings)} strong />
      <Stack direction="row" spacing={1} mt={1}>
        <Button variant="outlined" color="secondary" disabled={locked || Boolean(amending) || busy || lines.length === 0} onClick={onHold} sx={{ flex: 1 }}>{t("Hold order")}</Button>
        <Button variant="outlined" color="secondary" disabled={heldCount === 0} onClick={onHeld} sx={{ flex: 1 }}>{t("Resume ({0})", [heldCount])}</Button>
      </Stack>
      {sent && !sent.payment && ['NEW', 'IN_PREPARATION'].includes(sent.status) && (
        <Button variant="outlined" startIcon={<ArrowBackIcon />} onClick={onChangeOrder} sx={{ mt: 1 }}>{t("Add or change items")}</Button>
      )}
      {amending && <Button variant="text" color="secondary" onClick={onDiscardChanges} sx={{ mt: 1 }}>{t("Discard changes")}</Button>}
      {sent?.payment && (
        <Typography variant="body2" color="success.main" fontWeight={700} mt={1}>
          {sent.payment.method === 'credit' ? t("Billed on credit") : t("Paid by {0}", [payLabel(sent.payment.method).toUpperCase()])}
          {sent.payment.change > 0 ? (" " + t("· Change {0}", [money(sent.payment.change, settings)])) : ''}
        </Typography>
      )}
      {sent?.payment && sent.payment.method !== 'credit' ? (
        <Button variant="contained" size="large" sx={{ mt: 1, py: 1.5, borderRadius: 3.5, fontWeight: 800, boxShadow: (theme) => `0 12px 20px -10px ${alpha(theme.palette.primary.main, 0.7)}` }} onClick={onBill}>{t("Print bill")}</Button>
      ) : (
        <Button
          variant="contained" size="large" sx={{ mt: 1, py: 1.5, borderRadius: 3.5, fontWeight: 800, boxShadow: (theme) => `0 12px 20px -10px ${alpha(theme.palette.primary.main, 0.7)}` }} onClick={onPay}
          disabled={!canPay || busy || lines.length === 0 || sent?.status === 'CANCELLED'}
        >
          {sent?.payment ? t("Settle credit") : t("Collect Payment")}
        </Button>
      )}
    </Paper>
  );
}
