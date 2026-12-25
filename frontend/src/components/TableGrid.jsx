import { Box, ButtonBase, Typography } from '@mui/material';
import { amountOwed, STATUS_LABEL } from '../pricing.js';
import { tint } from '../theme.js';
import { t } from '../i18n.js';

export const OPEN_STATUSES = ['HELD', 'NEW', 'IN_PREPARATION', 'READY'];

/** The orders that keep a table busy: on hold, in the kitchen, or served and not paid. */
export const ordersAt = (orders, number) => orders.filter((o) => o.type === 'DINE_IN' && o.tableNo === number
  && (o.status === 'HELD' || OPEN_STATUSES.includes(o.status) || (amountOwed(o) && !o.payment)));

export default function TableGrid({ count, orders, selected, onPick }) {
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(110px, 1fr))', gap: 1.25 }}>
      {Array.from({ length: count }, (_, i) => String(i + 1)).map((number) => {
        const open = ordersAt(orders, number);
        const chosen = selected === number;
        return (
          <ButtonBase
            key={number} onClick={() => onPick(number, open)}
            sx={{
              height: 92, flexDirection: 'column', borderRadius: 3.5, border: '1px solid', position: 'relative', overflow: 'hidden',
              borderColor: chosen || open.length ? 'primary.main' : 'divider', bgcolor: chosen ? 'primary.main' : open.length ? tint : 'background.paper',
              color: chosen ? '#fff' : 'text.primary', boxShadow: '0 1px 2px rgba(16,24,40,.05), 0 4px 10px -4px rgba(16,24,40,.12)',
              transition: 'transform .18s ease, box-shadow .22s ease',
              '&:hover': { transform: 'translateY(-3px)', boxShadow: '0 14px 24px -12px rgba(16,24,40,.35)' },
              '&::after': { content: '""', position: 'absolute', left: 0, right: 0, top: 0, height: 4, bgcolor: chosen ? 'rgba(255,255,255,.6)' : open.length ? 'primary.main' : 'success.main' },
            }}
          >
            <Typography variant="h6" fontWeight={700}>{t("Table")} {number}</Typography>
            <Typography variant="caption">{open.length ? t(open[0].status === 'COMPLETED' ? 'To pay' : STATUS_LABEL[open[0].status]) + (open.length > 1 ? ` +${open.length - 1}` : '') : t("Free")}</Typography>
          </ButtonBase>
        );
      })}
    </Box>
  );
}
