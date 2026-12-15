import { Box, Button, Chip, Divider, IconButton, Paper, Stack, TextField, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import RemoveIcon from '@mui/icons-material/Remove';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import EditIcon from '@mui/icons-material/Edit';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import PersonIcon from '@mui/icons-material/Person';
import { describeChange, money, STATUS_LABEL } from '../pricing.js';
import { tint } from '../theme.js';

function Row({ label, value, strong }) {
  return (
    <Stack direction="row" justifyContent="space-between">
      <Typography variant={strong ? 'h6' : 'body2'} fontWeight={strong ? 700 : 400}>{label}</Typography>
      <Typography variant={strong ? 'h6' : 'body2'} fontWeight={strong ? 700 : 500}>{value}</Typography>
    </Stack>
  );
}

export default function CartPanel({
  lines, totals, settings, discountPercent, note, sent, orderType, tableNo, customer, heldCount, busy,
  onType, onTable, onCustomer, onQty, onEdit, onRemove, onHold, onHeld, onPay, onBill, amending, onChangeOrder, onDiscardChanges,
}) {
  const locked = Boolean(sent);
  return (
    <Paper sx={{ display: 'flex', flexDirection: 'column', minHeight: 0, p: 1.5 }}>
      <Stack direction="row" alignItems="center" justifyContent="space-between">
        <Typography variant="h6" fontWeight={700} color="secondary">{sent ? `Order #${sent.number}` : amending ? `Changing #${amending.number}` : 'Current Order'}</Typography>
        {sent && <Chip color={sent.status === 'CANCELLED' ? 'error' : 'primary'} label={`KOT: ${STATUS_LABEL[sent.status]}`} />}
      </Stack>
      <Stack direction="row" spacing={1} mt={1}>
        <ToggleButtonGroup exclusive size="small" color="primary" value={orderType} disabled={locked} onChange={(e, v) => v && onType(v)}>
          <ToggleButton value="DINE_IN" sx={{ whiteSpace: 'nowrap' }}>Dine in</ToggleButton>
          <ToggleButton value="TAKEAWAY">Takeaway</ToggleButton>
        </ToggleButtonGroup>
        {orderType === 'DINE_IN' && (
          <Button variant={tableNo ? 'contained' : 'outlined'} disabled={locked} onClick={onTable} sx={{ flex: 1 }}>
            {tableNo ? `Table ${tableNo}` : 'Select table'}
          </Button>
        )}
      </Stack>
      <Button variant="outlined" color="secondary" startIcon={<PersonIcon />} disabled={locked} onClick={onCustomer} sx={{ mt: 1, justifyContent: 'flex-start' }}>
        {customer ? customer.name : 'Add customer'}
      </Button>
      <Divider sx={{ my: 1 }} />
      <Box sx={{ flex: 1, overflowY: 'auto', minHeight: 80 }}>
        {lines.length === 0 && <Typography color="text.secondary" textAlign="center" mt={4}>Tap a product or scan a barcode.</Typography>}
        {lines.map((l) => (
          <Box key={l.key} sx={{ py: 1, borderBottom: '1px solid #E5E7EB' }}>
            <Stack direction="row" justifyContent="space-between" spacing={1}>
              <Typography fontWeight={700}>{l.name}</Typography>
              <Typography fontWeight={700} noWrap flexShrink={0}>{money(l.unitPrice * l.qty, settings)}</Typography>
            </Stack>
            <Typography variant="caption" color="text.secondary">{l.qty} × {money(l.unitPrice, settings)}</Typography>
            {(l.changes.length > 0 || l.instructions) && <Chip size="small" color="primary" variant="outlined" label="Customized" sx={{ ml: 1 }} />}
            {l.changes.map((c) => (
              <Typography key={c.recipeItemId} variant="body2" color={c.finalQty === 0 ? 'error' : 'text.primary'} sx={{ pl: 1 }}>
                {describeChange(c)}{c.charge > 0 ? ` (+${money(c.charge, settings)})` : ''}
              </Typography>
            ))}
            {l.instructions && <Typography variant="body2" fontStyle="italic" sx={{ pl: 1 }}>“{l.instructions}”</Typography>}
            {discountPercent > 0 && (
              <Typography variant="body2" color="success.main" sx={{ pl: 1 }}>
                Discount {discountPercent}%: − {money((l.unitPrice * l.qty * discountPercent) / 100, settings)}
              </Typography>
            )}
            {!locked && (
              <Stack direction="row" alignItems="center" spacing={0.5}>
                <IconButton aria-label={`Less ${l.name}`} onClick={() => onQty(l.key, -1)}><RemoveIcon /></IconButton>
                <Typography fontWeight={700} minWidth={24} textAlign="center">{l.qty}</Typography>
                <IconButton aria-label={`More ${l.name}`} onClick={() => onQty(l.key, 1)}><AddIcon /></IconButton>
                <Box flex={1} />
                {l.customizable && <Button size="small" startIcon={<EditIcon />} onClick={() => onEdit(l)}>Edit</Button>}
                <IconButton aria-label={`Remove ${l.name}`} color="error" onClick={() => onRemove(l.key)}><DeleteOutlineIcon /></IconButton>
              </Stack>
            )}
          </Box>
        ))}
      </Box>
      {note && <Typography variant="body2" sx={{ bgcolor: tint, p: 1, borderRadius: 1, mb: 1 }}>Note: {note}</Typography>}
      <Divider sx={{ mb: 1 }} />
      <Row label="Subtotal" value={money(totals.subtotal, settings)} />
      <Row label={`Discount${discountPercent ? ` (${discountPercent}%)` : ''}`} value={money(totals.discount, settings)} />
      <Row label={`${settings.taxName} (${settings.taxPercent}%)`} value={money(totals.tax, settings)} />
      <Row label="Total" value={money(totals.total, settings)} strong />
      <Stack direction="row" spacing={1} mt={1}>
        <Button variant="outlined" color="secondary" disabled={locked || Boolean(amending) || busy || lines.length === 0} onClick={onHold} sx={{ flex: 1 }}>Hold order</Button>
        <Button variant="outlined" color="secondary" disabled={heldCount === 0} onClick={onHeld} sx={{ flex: 1 }}>Resume ({heldCount})</Button>
      </Stack>
      {sent && !sent.payment && ['NEW', 'IN_PREPARATION'].includes(sent.status) && (
        <Button variant="outlined" startIcon={<ArrowBackIcon />} onClick={onChangeOrder} sx={{ mt: 1 }}>Back: change ingredients</Button>
      )}
      {amending && <Button variant="text" color="secondary" onClick={onDiscardChanges} sx={{ mt: 1 }}>Discard changes</Button>}
      {sent?.payment && (
        <Typography variant="body2" color="success.main" fontWeight={700} mt={1}>
          {sent.payment.method === 'credit' ? 'Billed on credit' : `Paid by ${sent.payment.method.toUpperCase()}`}
          {sent.payment.change > 0 ? ` · Change ${money(sent.payment.change, settings)}` : ''}
        </Typography>
      )}
      {sent?.payment && sent.payment.method !== 'credit' ? (
        <Button variant="contained" size="large" sx={{ mt: 1, py: 1.5 }} onClick={onBill}>Print bill</Button>
      ) : (
        <Button
          variant="contained" size="large" sx={{ mt: 1, py: 1.5 }} onClick={onPay}
          disabled={busy || lines.length === 0 || sent?.status === 'CANCELLED'}
        >
          {sent?.payment ? 'Settle credit' : 'Collect Payment'}
        </Button>
      )}
    </Paper>
  );
}
