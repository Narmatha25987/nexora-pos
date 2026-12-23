import { useState } from 'react';
import { Box, Button, Collapse, Stack, TextField, Typography } from '@mui/material';
import CalculateOutlinedIcon from '@mui/icons-material/CalculateOutlined';
import { OMR_DENOMINATIONS, countCash } from '../../../shared/cash.js';
import { money } from '../pricing.js';
import { t } from '../i18n.js';

const faceName = (v) => (v >= 1 ? t("{0} rial", [v]) : t("{0} baisa", [Math.round(v * 1000)]));

// Enter how many of each note and coin are in the drawer; the total is filled into "Counted cash".
export default function CashCount({ settings, counts = {}, onChange }) {
  const [open, setOpen] = useState(false);
  if (settings.currencyCode !== 'OMR') return null;
  const set = (value) => (e) => {
    const next = { ...counts, [value]: e.target.value.replace(/\D/g, '').slice(0, 4) };
    onChange(next, Object.values(next).some((n) => n !== '') ? String(countCash(next)) : '');
  };
  return (
    <Box>
      <Button size="small" startIcon={<CalculateOutlinedIcon />} onClick={() => setOpen(!open)} aria-expanded={open}>{t("Count notes and coins")}</Button>
      <Collapse in={open} unmountOnExit>
        {[[t("Notes"), OMR_DENOMINATIONS.notes], [t("Coins"), OMR_DENOMINATIONS.coins]].map(([title, values]) => (
          <Box key={title} sx={{ mt: 1 }}>
            <Typography variant="caption" color="text.secondary" fontWeight={700}>{title}</Typography>
            {values.map((v) => (
              <Stack key={v} direction="row" alignItems="center" spacing={1.5} sx={{ mt: 0.75 }}>
                <Typography variant="body2" sx={{ width: 90 }}>{faceName(v)}</Typography>
                <TextField size="small" sx={{ width: 90 }} value={counts[v] ?? ''} onChange={set(v)} placeholder="0" inputProps={{ inputMode: 'numeric', 'aria-label': faceName(v), style: { textAlign: 'center' } }} />
                <Typography variant="body2" sx={{ flex: 1, textAlign: 'right' }} color={Number(counts[v]) ? 'text.primary' : 'text.secondary'}>{money(countCash({ [v]: counts[v] }), settings)}</Typography>
              </Stack>
            ))}
          </Box>
        ))}
      </Collapse>
    </Box>
  );
}
