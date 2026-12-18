import { useState } from 'react';
import { Alert, Box, ButtonBase, Chip, Snackbar, Stack, Typography } from '@mui/material';
import { alpha, darken, lighten } from '@mui/material/styles';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import Breadcrumb from './Breadcrumb.jsx';
import { GROUP_ICONS, NAV_ICONS } from '../navIcons.jsx';
import { t } from '../i18n.js';

// The landing page of a main module: its pages as a grid of tiles. Pages that are built open; the others are
// shown dimmed with the phase that builds them (no fake pages). `group` is already filtered to what the person may open.
export default function ModuleLanding({ group, lastPage, onHome, onOpen }) {
  const GroupIcon = GROUP_ICONS[group.key];
  const readyCount = group.items.filter((i) => i.status === 'ready').length;
  const [notice, setNotice] = useState('');
  const phases = group.items.map((i) => i.phase).filter(Boolean);
  const first = phases.length ? Math.min(...phases) : null;
  const last = phases.length ? Math.max(...phases) : null;
  return (
    <Box sx={{ height: '100%', overflowY: 'auto', p: { xs: 2, md: 4 } }}>
      <Box sx={{ maxWidth: 1280, mx: 'auto' }}>
        <Breadcrumb crumbs={[{ label: 'Home', onClick: onHome }, { label: group.label }]} />

        <Stack direction="row" alignItems="center" spacing={2} sx={{ mt: 2, mb: 3.5, animation: 'riseIn .4s ease both' }}>
          {GroupIcon && (
            <Box sx={(theme) => ({
              width: 56, height: 56, borderRadius: 3.5, display: 'grid', placeItems: 'center', color: '#fff', flexShrink: 0,
              backgroundImage: `linear-gradient(135deg, ${lighten(theme.palette.primary.main, 0.1)}, ${darken(theme.palette.primary.main, 0.1)})`,
              boxShadow: `0 10px 22px -8px ${alpha(theme.palette.primary.main, 0.7)}`,
              '& svg': { fontSize: 28 },
            })}><GroupIcon /></Box>
          )}
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Typography component="h1" variant="h4" sx={{ fontSize: { xs: 26, md: 32 }, lineHeight: 1.15 }}>{t(group.label)}</Typography>
            <Typography color="text.secondary" sx={{ mt: 0.5 }}>{t(group.description)}</Typography>
          </Box>
          <Chip label={t("{0} of {1} ready", [readyCount, group.items.length])} sx={{ display: { xs: 'none', sm: 'inline-flex' }, bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider', color: 'text.secondary' }} />
        </Stack>

        {readyCount < group.items.length && (
          <Alert severity="info" sx={{ mb: 2.5, borderRadius: 3 }}>
            {readyCount === 0
              ? (first ? (first === last ? t("Nothing in {0} is built yet. These are the planned screens (Phase {1}). Tap one to see when it is planned.", [t(group.label), first]) : t("Nothing in {0} is built yet. These are the planned screens (Phase {1} to {2}). Tap one to see when it is planned.", [t(group.label), first, last])) : t("Nothing in {0} is built yet. These are the planned screens. Tap one to see when it is planned.", [t(group.label)]))
              : t("Dimmed tiles are planned and do not open yet. Tap one to see when it is planned.")}
          </Alert>
        )}

        <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: 2.5, gridAutoRows: '1fr', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 280px), 1fr))' }}>
          {group.items.map((item, index) => {
            const Icon = NAV_ICONS[item.icon];
            const ready = item.status === 'ready';
            const soon = item.phase ? t("Phase {0}", [item.phase]) : t("Planned");
            const current = lastPage === item.key;
            return (
              <li key={item.key} style={{ display: 'flex', animation: `riseIn .45s ease both`, animationDelay: `${Math.min(index, 10) * 45}ms` }}>
                <ButtonBase
                  onClick={() => (ready ? onOpen(item.key) : setNotice(item.phase ? t("{0} is planned for Phase {1}. It does not open yet.", [t(item.label), item.phase]) : t("{0} is planned, but not scheduled yet. It does not open yet.", [t(item.label)])))} aria-current={current ? 'true' : undefined}
                  aria-label={ready ? t(item.label) : t("{0} ({1}, not available yet)", [t(item.label), soon.toLowerCase()])}
                  sx={(theme) => {
                    const main = theme.palette.primary.main;
                    return {
                      position: 'relative', overflow: 'hidden', width: '100%', minHeight: 132, p: 2.5, gap: 2, display: 'flex', flexDirection: 'column', alignItems: 'flex-start', justifyContent: 'flex-start', textAlign: 'left',
                      borderRadius: 4, border: '1px solid', borderColor: current ? main : 'divider',
                      bgcolor: ready ? 'background.paper' : alpha(theme.palette.background.paper, 0.55),
                      boxShadow: ready ? '0 1px 2px rgba(16,24,40,.04), 0 1px 3px rgba(16,24,40,.06)' : 'none',
                      transition: 'transform .2s ease, box-shadow .25s ease, border-color .2s ease',
                      '&::before': ready ? { content: '""', position: 'absolute', inset: 0, background: `radial-gradient(260px 120px at 100% 0%, ${alpha(main, 0.10)}, transparent 70%)`, opacity: current ? 1 : 0, transition: 'opacity .25s ease' } : undefined,
                      '&:hover': ready ? { transform: 'translateY(-4px)', borderColor: alpha(main, 0.55), boxShadow: `0 18px 32px -14px ${alpha(main, 0.35)}, 0 2px 6px rgba(16,24,40,.06)`, '&::before': { opacity: 1 }, '& .go': { opacity: 1, transform: 'translateX(0)' } } : undefined,
                      '&:active': ready ? { transform: 'translateY(-1px)' } : undefined,
                      ...(ready ? {} : { borderStyle: 'dashed', cursor: 'help' }),
                      '&.Mui-focusVisible': { outline: `3px solid ${alpha(main, 0.5)}`, outlineOffset: 2 },
                    };
                  }}
                >
                  <Stack direction="row" alignItems="flex-start" justifyContent="space-between" sx={{ width: '100%', position: 'relative' }}>
                    <Box sx={(theme) => ({
                      width: 48, height: 48, flexShrink: 0, borderRadius: 3, display: 'grid', placeItems: 'center',
                      ...(ready
                        ? { color: '#fff', backgroundImage: `linear-gradient(135deg, ${lighten(theme.palette.primary.main, 0.12)}, ${theme.palette.primary.main})`, boxShadow: `0 8px 16px -8px ${alpha(theme.palette.primary.main, 0.8)}` }
                        : { color: '#98A2B3', bgcolor: 'var(--track)' }),
                    })}>
                      <Icon />
                    </Box>
                    {ready
                      ? <ArrowForwardIcon className="go" sx={{ color: 'primary.main', opacity: 0, transform: 'translateX(-6px)', transition: 'all .25s ease' }} />
                      : <Chip size="small" label={soon} sx={{ height: 24, bgcolor: 'var(--soft-bg)', color: '#667085', border: '1px solid var(--line)' }} />}
                  </Stack>
                  <Box sx={{ minWidth: 0, position: 'relative' }}>
                    <Typography fontWeight={700} fontSize={17} lineHeight={1.3} color={ready ? 'text.primary' : '#667085'}>{t(item.label)}</Typography>
                    <Typography variant="body2" sx={{ mt: 0.5 }} color={ready ? 'text.secondary' : '#98A2B3'}>{t(item.description)}</Typography>
                  </Box>
                </ButtonBase>
              </li>
            );
          })}
        </Box>
      </Box>
      <Snackbar open={Boolean(notice)} autoHideDuration={3500} onClose={() => setNotice('')} message={notice} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }} />
    </Box>
  );
}
