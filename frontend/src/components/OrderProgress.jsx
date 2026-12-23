import { Box, Stack, Typography } from '@mui/material';
import CheckIcon from '@mui/icons-material/Check';
import { t } from '../i18n.js';

const STEPS = [['NEW', 'Confirmed'], ['IN_PREPARATION', 'Preparing'], ['READY', 'Ready'], ['COMPLETED', 'Completed']];

// Where an order is on its way through the kitchen. Held and cancelled orders are not on that way, so they show nothing.
export default function OrderProgress({ status }) {
  const at = STEPS.findIndex(([key]) => key === status);
  if (at < 0) return null;
  const color = at >= 2 ? 'success.main' : 'primary.main';
  return (
    <Stack component="ol" direction="row" aria-label={t("Order progress")} sx={{ listStyle: 'none', p: 0, m: 0, mt: 1 }}>
      {STEPS.map(([key, label], i) => {
        const reached = i <= at;
        const done = i < at || status === 'COMPLETED';
        return (
          <Box component="li" key={key} aria-current={i === at ? 'step' : undefined} sx={{ flex: 1, minWidth: 0, textAlign: 'center', position: 'relative', '&::before': { content: '""', display: i === 0 ? 'none' : 'block', position: 'absolute', top: 8, right: 'calc(50% + 11px)', left: 'calc(-50% + 11px)', height: 3, borderRadius: 2, bgcolor: reached ? color : 'divider' } }}>
            <Box sx={{ width: 18, height: 18, mx: 'auto', borderRadius: '50%', display: 'grid', placeItems: 'center', border: '2px solid', borderColor: reached ? color : 'divider', bgcolor: done ? color : 'transparent' }}>
              {done ? <CheckIcon sx={{ fontSize: 12, color: '#fff' }} /> : i === at && <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: color }} />}
            </Box>
            <Typography fontSize={11} noWrap fontWeight={i === at ? 800 : 500} color={reached ? 'text.primary' : 'text.secondary'} mt={0.25}>{t(label)}</Typography>
          </Box>
        );
      })}
    </Stack>
  );
}
