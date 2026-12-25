import { useState } from 'react';
import { Box, ButtonBase, Chip, LinearProgress, Snackbar, Stack, Typography } from '@mui/material';
import { alpha, darken, lighten, useTheme } from '@mui/material/styles';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import Breadcrumb from './Breadcrumb.jsx';
import { GROUP_ICONS, NAV_ICONS } from '../navIcons.jsx';
import { t } from '../i18n.js';

// Each available page gets its own accent so the screen has colour and the tiles are easy to tell apart.
// The first tile follows the person's theme colour; the others stay mixed.
const ACCENTS = ['#F97316', '#3B82F6', '#10B981', '#8B5CF6', '#EC4899', '#14B8A6', '#F59E0B', '#6366F1'];
// Theme colours that look like one of the mixed ones: that tile takes orange instead, so no two look alike.
const LOOKS_LIKE = { '#2563EB': '#3B82F6', '#1E8E5A': '#10B981', '#8B5CF6': '#8B5CF6', '#0E8C99': '#14B8A6' };
const tileColour = (index, theme) => {
  if (index === 0) return theme;
  const colour = ACCENTS[index % ACCENTS.length];
  return colour === LOOKS_LIKE[theme.toUpperCase()] ? ACCENTS[0] : colour;
};

// The landing page of a main module: a banner, then the pages that open, then the planned ones (dimmed, with the phase
// that builds them: no fake pages). `group` is already filtered to what the person may open.
export default function ModuleLanding({ group, lastPage, onHome, onOpen }) {
  const GroupIcon = GROUP_ICONS[group.key];
  const themeColour = useTheme().palette.primary.main;
  const ready = group.items.filter((i) => i.status === 'ready');
  const planned = group.items.filter((i) => i.status !== 'ready');
  const [notice, setNotice] = useState('');
  const phases = group.items.map((i) => i.phase).filter(Boolean);
  const first = phases.length ? Math.min(...phases) : null;
  const last = phases.length ? Math.max(...phases) : null;
  const percent = group.items.length ? Math.round((ready.length / group.items.length) * 100) : 0;

  const plannedNotice = (item) => (item.phase
    ? t("{0} is planned for Phase {1}. It does not open yet.", [t(item.label), item.phase])
    : t("{0} is planned, but not scheduled yet. It does not open yet.", [t(item.label)]));

  return (
    <Box sx={{ height: '100%', overflowY: 'auto', p: { xs: 2, md: 4 }, position: 'relative' }}>
      <Box sx={{ maxWidth: 1280, mx: 'auto' }}>
        <Breadcrumb crumbs={[{ label: 'Home', onClick: onHome }, { label: group.label }]} />

        <Box sx={(theme) => ({
          position: 'relative', overflow: 'hidden', mt: 1.5, mb: 3, p: { xs: 1.5, md: 2 }, borderRadius: 3, color: '#fff', border: `1px solid ${alpha(theme.palette.primary.dark, 0.5)}`, animation: 'riseIn .4s ease both',
          backgroundImage: `linear-gradient(120deg, ${darken(theme.palette.primary.main, 0.25)} 0%, ${theme.palette.primary.main} 55%, ${lighten(theme.palette.primary.main, 0.2)} 100%)`,
          boxShadow: `0 0 0 4px ${alpha(theme.palette.primary.main, 0.14)}, 0 0 0 5px ${alpha(theme.palette.primary.main, 0.28)}, 0 14px 26px -12px ${alpha(theme.palette.primary.main, 0.65)}`,
          '&::before': { content: '""', position: 'absolute', width: 180, height: 180, borderRadius: '50%', right: -50, top: -90, background: 'rgba(255,255,255,.14)' },
          '&::after': { content: '""', position: 'absolute', width: 110, height: 110, borderRadius: '50%', right: 110, bottom: -70, background: 'rgba(255,255,255,.10)' },
        })}>
          <Stack direction={{ xs: 'column', md: 'row' }} alignItems={{ md: 'center' }} spacing={{ xs: 1.5, md: 3 }} sx={{ position: 'relative', zIndex: 1 }}>
            <Stack direction="row" alignItems="center" spacing={1.5} sx={{ flex: 1, minWidth: 0 }}>
              {GroupIcon && (
                <Box sx={{ width: 44, height: 44, borderRadius: 2.5, display: 'grid', placeItems: 'center', flexShrink: 0, bgcolor: 'rgba(255,255,255,.2)', border: '1px solid rgba(255,255,255,.35)', backdropFilter: 'blur(6px)', '& svg': { fontSize: 24 } }}>
                  <GroupIcon />
                </Box>
              )}
              <Box sx={{ minWidth: 0 }}>
                <Typography component="h1" sx={{ fontSize: { xs: 20, md: 24 }, fontWeight: 800, lineHeight: 1.15, letterSpacing: '-0.3px' }}>{t(group.label)}</Typography>
                <Typography sx={{ mt: 0.25, opacity: 0.92, fontSize: { xs: 12.5, md: 13.5 } }}>{t(group.description)}</Typography>
              </Box>
            </Stack>
            <Box sx={{ minWidth: { md: 200 } }}>
              <Stack direction="row" spacing={1} mb={0.75}>
                <Chip label={t("{0} available", [ready.length])} sx={{ bgcolor: 'rgba(255,255,255,.95)', color: 'text.primary', fontWeight: 700, height: 24 }} />
                {planned.length > 0 && <Chip label={t("{0} coming soon", [planned.length])} sx={{ bgcolor: 'rgba(255,255,255,.2)', color: '#fff', fontWeight: 600, border: '1px solid rgba(255,255,255,.35)' }} />}
              </Stack>
              <LinearProgress variant="determinate" value={percent} sx={{ height: 6, borderRadius: 3, bgcolor: 'rgba(255,255,255,.25)', '& .MuiLinearProgress-bar': { bgcolor: '#fff', borderRadius: 4 } }} />
            </Box>
          </Stack>
        </Box>

        {ready.length > 0 && (
          <>
            <Typography sx={{ fontWeight: 700, fontSize: 13, letterSpacing: 1, textTransform: 'uppercase', color: 'text.secondary', mb: 1.5 }}>{t("Available now")}</Typography>
            <Box component="ul" sx={{ listStyle: 'none', m: 0, mb: 4, p: 0, display: 'grid', gap: 2.5, gridAutoRows: '1fr', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 280px), 1fr))' }}>
              {ready.map((item, index) => {
                const Icon = NAV_ICONS[item.icon];
                const accent = tileColour(index, themeColour);
                const current = lastPage === item.key;
                return (
                  <li key={item.key} style={{ display: 'flex', animation: 'riseIn .45s ease both', animationDelay: `${Math.min(index, 10) * 45}ms` }}>
                    <ButtonBase
                      onClick={() => onOpen(item.key)} aria-label={t(item.label)} aria-current={current ? 'true' : undefined}
                      sx={{
                        position: 'relative', overflow: 'hidden', width: '100%', minHeight: 150, p: 2.5, gap: 2, display: 'flex', flexDirection: 'column', alignItems: 'flex-start', justifyContent: 'flex-start', textAlign: 'left',
                        borderRadius: 4, border: '1px solid', borderColor: current ? accent : 'divider', bgcolor: 'background.paper',
                        boxShadow: '0 1px 2px rgba(16,24,40,.04), 0 1px 3px rgba(16,24,40,.06)',
                        backgroundImage: `radial-gradient(240px 130px at 100% 0%, ${alpha(accent, 0.14)}, transparent 70%)`,
                        transition: 'transform .2s ease, box-shadow .25s ease, border-color .2s ease',
                        '&::after': { content: '""', position: 'absolute', left: 0, right: 0, top: 0, height: 4, background: `linear-gradient(90deg, ${accent}, ${alpha(accent, 0.35)})` },
                        '&:hover': { transform: 'translateY(-5px)', borderColor: alpha(accent, 0.6), boxShadow: `0 20px 34px -14px ${alpha(accent, 0.45)}, 0 2px 6px rgba(16,24,40,.06)`, '& .go': { opacity: 1, transform: 'none' } },
                        '&:active': { transform: 'translateY(-1px)' },
                        '&.Mui-focusVisible': { outline: `3px solid ${alpha(accent, 0.5)}`, outlineOffset: 2 },
                      }}
                    >
                      <Stack direction="row" alignItems="flex-start" justifyContent="space-between" sx={{ width: '100%' }}>
                        <Box sx={{ width: 52, height: 52, flexShrink: 0, borderRadius: 3, display: 'grid', placeItems: 'center', color: '#fff', backgroundImage: `linear-gradient(135deg, ${lighten(accent, 0.15)}, ${darken(accent, 0.08)})`, boxShadow: `0 10px 18px -8px ${alpha(accent, 0.8)}` }}>
                          {Icon && <Icon />}
                        </Box>
                        <Stack className="go" direction="row" alignItems="center" spacing={0.5} sx={{ color: accent, fontWeight: 700, fontSize: 13, opacity: 0, transform: 'translateX(-6px)', transition: 'all .25s ease' }}>
                          <span>{t("Open")}</span><ArrowForwardIcon sx={{ fontSize: 18 }} />
                        </Stack>
                      </Stack>
                      <Box sx={{ minWidth: 0 }}>
                        <Typography fontWeight={700} fontSize={17} lineHeight={1.3}>{t(item.label)}</Typography>
                        <Typography variant="body2" sx={{ mt: 0.5 }} color="text.secondary">{t(item.description)}</Typography>
                      </Box>
                    </ButtonBase>
                  </li>
                );
              })}
            </Box>
          </>
        )}

        {planned.length > 0 && (
          <>
            <Stack direction="row" alignItems="baseline" spacing={1.5} flexWrap="wrap" useFlexGap sx={{ mb: 1.5 }}>
              <Typography sx={{ fontWeight: 700, fontSize: 13, letterSpacing: 1, textTransform: 'uppercase', color: 'text.secondary' }}>{t("Coming soon")}</Typography>
            </Stack>
            <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: 1.75, gridAutoRows: '1fr', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 300px), 1fr))' }}>
              {planned.map((item, index) => {
                const Icon = NAV_ICONS[item.icon];
                const soon = item.phase ? t("Phase {0}", [item.phase]) : t("Planned");
                return (
                  <li key={item.key} style={{ display: 'flex', animation: 'riseIn .45s ease both', animationDelay: `${Math.min(index, 10) * 35}ms` }}>
                    <ButtonBase
                      onClick={() => setNotice(plannedNotice(item))} aria-label={t("{0} ({1}, not available yet)", [t(item.label), soon.toLowerCase()])}
                      sx={(theme) => ({
                        width: '100%', p: 1.75, gap: 1.5, display: 'flex', alignItems: 'center', textAlign: 'left', borderRadius: 3.5, border: '1px dashed', borderColor: alpha(theme.palette.text.primary, 0.35), cursor: 'help',
                        bgcolor: alpha(theme.palette.text.primary, 0.07), boxShadow: '0 1px 2px rgba(16,24,40,.06)', transition: 'background-color .2s ease, border-color .2s ease',
                        '&:hover': { bgcolor: alpha(theme.palette.text.primary, 0.11), borderColor: alpha(theme.palette.primary.main, 0.6) },
                        '&.Mui-focusVisible': { outline: `3px solid ${alpha(theme.palette.primary.main, 0.5)}`, outlineOffset: 2 },
                      })}
                    >
                      <Box sx={{ width: 40, height: 40, flexShrink: 0, borderRadius: 2.5, display: 'grid', placeItems: 'center', color: 'text.secondary', bgcolor: (th) => alpha(th.palette.text.primary, 0.1) }}>{Icon && <Icon fontSize="small" />}</Box>
                      <Box sx={{ minWidth: 0, flex: 1 }}>
                        <Typography fontWeight={700} fontSize={15} lineHeight={1.3} color="text.primary">{t(item.label)}</Typography>
                        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', lineHeight: 1.35, mt: 0.25 }}>{t(item.description)}</Typography>
                      </Box>
                      <Chip size="small" label={soon} sx={{ height: 24, alignSelf: 'flex-start', fontWeight: 700, bgcolor: (th) => alpha(th.palette.primary.main, 0.14), color: 'primary.dark', border: '1px solid', borderColor: (th) => alpha(th.palette.primary.main, 0.4) }} />
                    </ButtonBase>
                  </li>
                );
              })}
            </Box>
          </>
        )}
      </Box>
      <Snackbar open={Boolean(notice)} autoHideDuration={3500} onClose={() => setNotice('')} message={notice} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }} />
    </Box>
  );
}
