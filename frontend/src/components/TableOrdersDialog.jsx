import { Box, Dialog, DialogContent, IconButton, Stack, Typography } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import TableRestaurantIcon from '@mui/icons-material/TableRestaurant';
import OrdersView from './OrdersView.jsx';
import { amountOwed, money } from '../pricing.js';
import { t } from '../i18n.js';

// One table's orders in a popup: what is still to pay on top, then a detailed card for each bill.
export default function TableOrdersDialog({ table, orders, settings, onClose, ...actions }) {
  const due = orders.filter((o) => o.status !== 'HELD' && amountOwed(o)).reduce((sum, o) => sum + o.totals.total, 0);
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth={orders.length > 1 ? 'md' : 'sm'} PaperProps={{ sx: { borderRadius: 4, overflow: 'hidden' } }}>
      <Stack direction="row" alignItems="center" spacing={1.5} sx={{ px: 2.5, py: 2, color: '#fff', background: (theme) => `linear-gradient(120deg, ${theme.palette.primary.light}, ${theme.palette.primary.dark})` }}>
        <Box sx={{ width: 46, height: 46, borderRadius: 3, display: 'grid', placeItems: 'center', bgcolor: 'rgba(255,255,255,.2)', flexShrink: 0 }}><TableRestaurantIcon /></Box>
        <Box flex={1}>
          <Typography variant="h6" fontWeight={800} lineHeight={1.2}>{t("Table {0}", [table])}</Typography>
          <Typography variant="body2" sx={{ opacity: 0.9 }}>{t("Open orders: {0}", [orders.length])}</Typography>
        </Box>
        <Box textAlign="end">
          <Typography variant="caption" display="block" sx={{ opacity: 0.9 }}>{t("To pay")}</Typography>
          <Typography variant="h6" fontWeight={800} lineHeight={1.2}>{money(due, settings)}</Typography>
        </Box>
        <IconButton aria-label={t("Close")} onClick={onClose} sx={{ color: '#fff', bgcolor: 'rgba(255,255,255,.16)', '&:hover': { bgcolor: 'rgba(255,255,255,.3)' } }}><CloseIcon fontSize="small" /></IconButton>
      </Stack>
      <DialogContent sx={{ p: 2, bgcolor: 'var(--soft-bg)' }}>
        <OrdersView only={orders} orders={orders} settings={settings} {...actions} />
      </DialogContent>
    </Dialog>
  );
}
