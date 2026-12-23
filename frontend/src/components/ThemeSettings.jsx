import { useState } from 'react';
import { Box, Button, ButtonBase, Collapse, Stack, Typography } from '@mui/material';
import { getContrastRatio } from '@mui/material/styles';
import CheckIcon from '@mui/icons-material/Check';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { ACCENTS, SIDEBARS, accentColor, sidebarLook, useAccent } from '../theme.js';
import { t } from '../i18n.js';

// One tap sets both the menu background and the highlight colour.
const THEMES = [
  { label: 'Classic', sidebar: 'navy', accent: 'orange' },
  { label: 'Ocean', sidebar: 'ocean', accent: 'blue' },
  { label: 'Forest', sidebar: 'forest', accent: 'green' },
  { label: 'Royal', sidebar: 'royal', accent: 'purple' },
  { label: 'Berry', sidebar: 'maroon', accent: 'maroon' },
  { label: 'Light', sidebar: 'white', accent: 'orange' },
];

const bar = (width, opacity = 0.45) => <Box sx={{ width, height: 4, borderRadius: 2, bgcolor: 'currentColor', opacity }} />;

// A small picture of the screen, so it is plain which colour lands where. 1 = menu background, 2 = highlight colour.
function Preview({ accent, sidebar }) {
  const look = sidebarLook(sidebar, accent);
  const main = accentColor(accent);
  const onMain = getContrastRatio(main, '#fff') > 2.5 ? '#fff' : '#1F2A3C';
  const num = (n) => (
    <Box component="span" sx={{ display: 'inline-grid', placeItems: 'center', width: 15, height: 15, borderRadius: '50%', bgcolor: '#fff', color: '#1F2A3C', border: '1px solid #1F2A3C', fontSize: 10, fontWeight: 800, flexShrink: 0 }}>{n}</Box>
  );
  const item = { px: 1, py: 0.5, borderRadius: 1.5, fontSize: 12, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 0.5 };
  return (
    <Box aria-hidden sx={{ display: 'flex', borderRadius: 2, overflow: 'hidden', border: '1px solid', borderColor: 'divider' }}>
      <Stack spacing={0.5} sx={{ width: 110, p: 1, background: look.css, color: look.dark ? '#fff' : '#1F2A3C' }}>
        <Box sx={{ ...item, justifyContent: 'flex-start' }}>{num(1)}{t("Menu")}</Box>
        <Box sx={{ ...item, bgcolor: main, color: onMain }}>{t("Home")}{num(2)}</Box>
        <Box sx={item}>{t("POS")}</Box>
        <Box sx={item}>{t("Orders")}</Box>
      </Stack>
      <Stack spacing={1} sx={{ flex: 1, p: 1.25, bgcolor: 'background.default' }}>
        <Typography fontSize={13} fontWeight={800}>{t("Page heading")}</Typography>
        <Box sx={{ borderRadius: 1.5, overflow: 'hidden', bgcolor: 'background.paper' }}>
          <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ px: 1, py: 0.5, bgcolor: `${main}22` }}>
            <Typography fontSize={11} fontWeight={700}>{t("Table header")}</Typography>{num(2)}
          </Stack>
          <Stack spacing={0.75} sx={{ p: 1, color: 'text.secondary' }}>{bar('80%', 0.3)}{bar('55%', 0.3)}</Stack>
        </Box>
        <Box sx={{ alignSelf: 'flex-start', display: 'flex', alignItems: 'center', gap: 0.75, px: 1.5, py: 0.5, borderRadius: 1.5, bgcolor: main, color: onMain, fontSize: 12, fontWeight: 700 }}>{t("Button")}{num(2)}</Box>
      </Stack>
    </Box>
  );
}

const tile = (chosen) => ({ flexDirection: 'column', gap: 0.5, p: 0.75, borderRadius: 2, border: '2px solid', borderColor: chosen ? 'primary.main' : 'transparent', width: 84 });

export default function ThemeSettings() {
  const { accent, setAccent, sidebar, setSidebar } = useAccent();
  const [custom, setCustom] = useState(false);
  const heading = (n, title, hint) => (
    <>
      <Typography fontWeight={700} sx={{ mt: 2.5, mb: 0.5 }}>{n}. {title}</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>{hint}</Typography>
    </>
  );
  return (
    <Box>
      <Typography fontWeight={700} sx={{ mb: 0.5 }}>{t("Colour Theme")}</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>{t("It is saved for your login on this device.")}</Typography>

      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 1, mb: 2 }}>
        {THEMES.map((x) => {
          const chosen = accent === x.accent && sidebar === x.sidebar;
          return (
            <ButtonBase
              key={x.label} aria-label={t("{0} theme", [t(x.label)])} aria-pressed={chosen}
              onClick={() => { setAccent(x.accent); setSidebar(x.sidebar); }}
              sx={{ flexDirection: 'column', gap: 0.5, p: 0.75, borderRadius: 2, border: '2px solid', borderColor: chosen ? 'primary.main' : 'divider' }}
            >
              <Box sx={{ display: 'flex', width: '100%', height: 40, borderRadius: 1.5, overflow: 'hidden', border: '1px solid #D5D9E0' }}>
                <Box sx={{ width: '38%', background: sidebarLook(x.sidebar, x.accent).css }} />
                <Box sx={{ flex: 1, bgcolor: '#F5F6FA', display: 'grid', placeItems: 'center' }}>
                  <Box sx={{ width: '60%', height: 14, borderRadius: 1, bgcolor: accentColor(x.accent), display: 'grid', placeItems: 'center', color: '#fff' }}>{chosen && <CheckIcon sx={{ fontSize: 13 }} />}</Box>
                </Box>
              </Box>
              <Typography variant="caption" fontWeight={chosen ? 700 : 500}>{t(x.label)}</Typography>
            </ButtonBase>
          );
        })}
      </Box>

      <Preview accent={accent} sidebar={sidebar} />
      <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.75 }}>
        1 = {t("Menu background")} · 2 = {t("Highlight colour")}<br />
        {t("Moving the cursor over a menu item shades it lightly. This is automatic.")}
      </Typography>

      <Button onClick={() => setCustom(!custom)} aria-expanded={custom} endIcon={<ExpandMoreIcon sx={{ transform: custom ? 'rotate(180deg)' : 'none' }} />} sx={{ mt: 1 }}>
        {t("Customise")}
      </Button>
      <Collapse in={custom} unmountOnExit>
        {heading(1, t("Menu background"), t("The menu on the left and the page headings. Dark, gradient or light."))}
        {['Dark', 'Gradient', 'Light'].map((group) => (
          <Box key={group} sx={{ mt: 1.5 }}>
            <Typography variant="caption" color="text.secondary" fontWeight={700} sx={{ textTransform: 'uppercase', letterSpacing: 1 }}>{t(group)}</Typography>
            <Stack direction="row" flexWrap="wrap" gap={1.5} sx={{ mt: 0.75 }}>
              {SIDEBARS.filter((x) => x.group === group).map((x) => {
                const look = sidebarLook(x.key, accent);
                const chosen = sidebar === x.key;
                return (
                  <Button key={x.key} onClick={() => setSidebar(x.key)} aria-label={t("{0} sidebar", [t(x.label)])} aria-pressed={chosen} sx={tile(chosen)}>
                    <Box sx={{ width: 64, height: 44, borderRadius: 1.5, background: look.css, border: '1px solid #D5D9E0', color: look.dark ? '#fff' : '#1F2A3C', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      {chosen ? <CheckIcon /> : bar(30)}
                    </Box>
                    <Typography variant="caption" fontWeight={chosen ? 700 : 500}>{t(x.label)}</Typography>
                  </Button>
                );
              })}
            </Stack>
          </Box>
        ))}

        {heading(2, t("Highlight colour"), t("The current page in the menu, buttons and table headers."))}
        <Stack direction="row" flexWrap="wrap" gap={1.5}>
          {ACCENTS.map((a) => {
            const chosen = accent === a.key;
            return (
              <Button key={a.key} onClick={() => setAccent(a.key)} aria-label={t("{0} theme", [t(a.label)])} aria-pressed={chosen} sx={tile(chosen)}>
                <Box sx={{ width: 40, height: 40, borderRadius: '50%', bgcolor: a.color, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff' }}>
                  {chosen && <CheckIcon />}
                </Box>
                <Typography variant="caption" fontWeight={chosen ? 700 : 500}>{t(a.label)}</Typography>
              </Button>
            );
          })}
        </Stack>
      </Collapse>
    </Box>
  );
}
