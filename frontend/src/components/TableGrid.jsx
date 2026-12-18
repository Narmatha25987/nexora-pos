import { Box, ButtonBase, Typography } from '@mui/material';
import { amountOwed, STATUS_LABEL } from '../pricing.js';
import { tint } from '../theme.js';
import { t } from '../i18n.js';

export const OPEN_STATUSES = ['HELD', 'NEW', 'IN_PREPARATION', 'READY'];

export default function TableGrid({ count, orders, selected, onPick }) {
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(110px, 1fr))', gap: 1.25 }}>
      {Array.from({ length: count }, (_, i) => String(i + 1)).map((number) => {
        const open = orders.filter((o) => o.type === 'DINE_IN' && o.tableNo === number
          && (o.status === 'HELD' || OPEN_STATUSES.includes(o.status) || (amountOwed(o) && !o.payment)));
        const chosen = selected === number;
        return (
          <ButtonBase
            key={number} onClick={() => onPick(number, open)}
            sx={{
              height: 90, flexDirection: 'column', borderRadius: 2, border: '2px solid',
              borderColor: chosen || open.length ? 'primary.main' : 'var(--line)', bgcolor: chosen ? 'primary.main' : open.length ? tint : 'background.paper',
              color: chosen ? '#fff' : 'text.primary',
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
