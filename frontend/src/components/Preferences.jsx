import { useState } from 'react';
import { Box, ButtonBase, IconButton, ListItemIcon, ListItemText, Menu, MenuItem, Tooltip, Typography } from '@mui/material';
import CheckIcon from '@mui/icons-material/Check';
import DarkModeOutlinedIcon from '@mui/icons-material/DarkModeOutlined';
import LightModeOutlinedIcon from '@mui/icons-material/LightModeOutlined';
import TranslateIcon from '@mui/icons-material/Translate';
import { LANGUAGES, t, useI18n } from '../i18n.js';
import { useColorMode } from '../theme.js';

const buttonSx = (bar) => (bar ? { border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper', width: 40, height: 40 } : { color: 'inherit' });

// One-click light / dark toggle. Light shows a full sun; dark shows a half-filled sun.
export function ModeMenu({ bar = true }) {
  const { setMode, resolved } = useColorMode();
  const dark = resolved === 'dark';
  const label = dark ? t('Switch to light mode') : t('Switch to dark mode');
  const icon = { fontSize: 16, position: 'relative', zIndex: 1, transition: 'color .25s' };
  return (
    <Tooltip title={label}>
      <ButtonBase
        role="switch" aria-checked={dark} aria-label={label} onClick={() => setMode(dark ? 'light' : 'dark')} dir="ltr"
        sx={{
          position: 'relative', width: 64, height: 34, borderRadius: 17, px: '7px', flexShrink: 0,
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          bgcolor: dark ? '#1E2A44' : '#FFE9C7', border: '1px solid', borderColor: dark ? '#33415F' : '#F7CF8C',
          boxShadow: dark ? 'inset 0 1px 3px rgba(0,0,0,.5)' : 'inset 0 1px 2px rgba(200,140,40,.25)', transition: 'background-color .25s, border-color .25s',
        }}
      >
        <Box sx={{
          position: 'absolute', top: 3, left: dark ? 33 : 3, width: 26, height: 26, borderRadius: '50%', transition: 'left .25s, background-color .25s',
          bgcolor: dark ? '#5B6B93' : '#fff', boxShadow: '0 1px 4px rgba(0,0,0,.3)',
        }} />
        <LightModeOutlinedIcon sx={{ ...icon, color: dark ? '#7D8AA8' : '#E08A00' }} />
        <DarkModeOutlinedIcon sx={{ ...icon, color: dark ? '#fff' : '#B9A98A' }} />
      </ButtonBase>
    </Tooltip>
  );
}

// Language choice; every name is written in its own language so it can always be found.
export function LanguageMenu({ bar = true }) {
  const { lang, setLanguage } = useI18n();
  const [anchor, setAnchor] = useState(null);
  const current = LANGUAGES.find((l) => l.code === lang) || LANGUAGES[0];
  return (
    <>
      <Tooltip title={t('Language')}>
        <IconButton aria-label={`${t('Language')}: ${current.native}`} onClick={(e) => setAnchor(e.currentTarget)} sx={buttonSx(bar)}><TranslateIcon /></IconButton>
      </Tooltip>
      <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }} slotProps={{ paper: { sx: { mt: 1, minWidth: 190, borderRadius: 3 } } }}>
        {LANGUAGES.map((l) => (
          <MenuItem key={l.code} selected={l.code === lang} lang={l.code} onClick={() => { setLanguage(l.code); setAnchor(null); }}>
            <Typography sx={{ flex: 1, fontWeight: l.code === lang ? 700 : 500 }}>{l.native}</Typography>
            {l.code === lang && <CheckIcon fontSize="small" color="primary" sx={{ ms: 2 }} />}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}

export default function Preferences({ bar = true }) {
  return (
    <Box sx={{ display: 'flex', gap: 1 }}>
      <LanguageMenu bar={bar} />
      <ModeMenu bar={bar} />
    </Box>
  );
}
