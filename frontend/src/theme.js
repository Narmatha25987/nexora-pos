import { createContext, useContext } from 'react';
import { alpha, createTheme, darken, lighten } from '@mui/material/styles';

// Same look as the Kayal / Nexora POS: orange accent by default, navy sidebar, light grey page, Inter font,
// accent-tinted table headers. Each user can pick another accent and sidebar colour in Settings.
// Buttons and fields stay full size because this app is used by touch.
export const ACCENTS = [
  { key: 'orange', label: 'Orange', color: '#F26B21' },
  { key: 'blue', label: 'Blue', color: '#2563EB' },
  { key: 'green', label: 'Green', color: '#1E8E5A' },
  { key: 'red', label: 'Red', color: '#E5484D' },
  { key: 'purple', label: 'Purple', color: '#8B5CF6' },
  { key: 'maroon', label: 'Maroon', color: '#7A1F2B' },
  { key: 'teal', label: 'Teal', color: '#0E8C99' },
];
export const DEFAULT_ACCENT = 'orange';

// Sidebar colour: dark, gradient or light. `color` is also the page-heading colour; `css` is the sidebar
// background; light ones (dark: false) get dark text. 'accent' follows the chosen accent colour.
const solid = (key, label, color) => ({ group: 'Dark', key, label, color, css: color, dark: true });
const gradient = (key, label, from, to) => ({ group: 'Gradient', key, label, color: from, css: `linear-gradient(180deg, ${from} 0%, ${to} 100%)`, dark: true });
const light = (key, label, css) => ({ group: 'Light', key, label, color: '#1F2A3C', css, dark: false });
export const SIDEBARS = [
  solid('navy', 'Navy', '#1F2A3C'), solid('charcoal', 'Charcoal', '#2B2F36'), solid('indigo', 'Indigo', '#2A2F5C'),
  solid('forest', 'Forest', '#17392E'), solid('teal', 'Teal', '#124B52'), solid('maroon', 'Maroon', '#4A1B26'),
  solid('brown', 'Brown', '#4A2C17'), solid('black', 'Black', '#111418'),
  { group: 'Gradient', key: 'accent', label: 'Accent', color: '#1F2A3C', dark: true },
  gradient('ocean', 'Ocean', '#1F2A3C', '#1E4FA8'), gradient('sunset', 'Sunset', '#5B1A2B', '#D9541E'),
  gradient('royal', 'Royal', '#2A1B4D', '#6D3FD1'), gradient('lagoon', 'Lagoon', '#123A44', '#14A3A3'),
  gradient('emerald', 'Emerald', '#14352B', '#1E8E5A'),
  light('white', 'White', '#FFFFFF'), light('cloud', 'Cloud', '#E9ECF1'), light('cream', 'Cream', '#FFF3E4'),
  light('sky', 'Sky', '#E3EEFF'), light('mint', 'Mint', '#E2F4EA'), light('blush', 'Blush', '#FCE8EC'),
];
export const DEFAULT_SIDEBAR = 'navy';
export const sidebarColor = (key) => (SIDEBARS.find((a) => a.key === key) || SIDEBARS[0]).color;
// What the sidebar itself looks like (the accent gradient needs the current accent colour).
export function sidebarLook(key, accent) {
  const item = SIDEBARS.find((x) => x.key === key) || SIDEBARS[0];
  if (item.key !== 'accent') return item;
  const main = (ACCENTS.find((x) => x.key === accent) || ACCENTS[0]).color;
  return { ...item, css: `linear-gradient(180deg, ${darken(main, 0.55)} 0%, ${main} 100%)`, color: darken(main, 0.55) };
}
export const accentColor = (key) => (ACCENTS.find((a) => a.key === key) || ACCENTS[0]).color;

// The choice is kept per user on this device; the last one used also colours the login page.
const keyFor = (userId) => (userId ? `touchpos.accent.${userId}` : 'touchpos.accent');
export function loadAccent(userId) {
  try {
    const saved = localStorage.getItem(keyFor(userId)) || (userId ? null : localStorage.getItem('touchpos.accent'));
    return ACCENTS.some((a) => a.key === saved) ? saved : DEFAULT_ACCENT;
  } catch {
    return DEFAULT_ACCENT;
  }
}
export function saveAccent(userId, key) {
  try {
    localStorage.setItem(keyFor(userId), key);
    localStorage.setItem('touchpos.accent', key);
  } catch { /* storage blocked: the choice lasts until the page is closed */ }
}

const sidebarKeyFor = (userId) => `touchpos.sidebar.${userId || 'device'}`;
export function loadSidebar(userId) {
  try {
    const saved = localStorage.getItem(sidebarKeyFor(userId)) || (userId ? null : localStorage.getItem(sidebarKeyFor()));
    return SIDEBARS.some((a) => a.key === saved) ? saved : DEFAULT_SIDEBAR;
  } catch {
    return DEFAULT_SIDEBAR;
  }
}
export function saveSidebar(userId, key) {
  try {
    localStorage.setItem(sidebarKeyFor(userId), key);
    localStorage.setItem(sidebarKeyFor(), key);
  } catch { /* storage blocked: the choice lasts until the page is closed */ }
}

// Light / dark / follow the device. Kept on this device (not per user) like the language.
export const MODES = ['light', 'dark', 'system'];
const MODE_KEY = 'touchpos.mode';
export function loadMode() {
  try { const saved = localStorage.getItem(MODE_KEY); return MODES.includes(saved) ? saved : 'light'; } catch { return 'light'; }
}
export function saveMode(mode) {
  try { localStorage.setItem(MODE_KEY, mode); } catch { /* storage blocked: lasts until the page closes */ }
}
export const prefersDark = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches;
export const resolveMode = (mode, systemDark = prefersDark()) => (mode === 'system' ? (systemDark ? 'dark' : 'light') : mode);
export const ColorModeContext = createContext({ mode: 'light', resolved: 'light', setMode: () => {} });
export const useColorMode = () => useContext(ColorModeContext);

export const AccentContext = createContext({ accent: DEFAULT_ACCENT, setAccent: () => {}, sidebar: DEFAULT_SIDEBAR, setSidebar: () => {} });
export const useAccent = () => useContext(AccentContext);

const FONTS = '"Inter", "Noto Sans Arabic", "Noto Sans Devanagari", "Segoe UI", "Nirmala UI", "Roboto", "Helvetica", "Arial", sans-serif';

// mode: 'light' or 'dark' (already resolved); direction: 'rtl' for Arabic.
export function buildTheme(accentKey = DEFAULT_ACCENT, sidebarKey = DEFAULT_SIDEBAR, mode = 'light', direction = 'ltr') {
  const main = accentColor(accentKey);
  const dark = mode === 'dark';
  const ink = dark ? '#E7EAF1' : '#1F2A3C';
  const line = dark ? 'rgba(255,255,255,.10)' : '#E8EBF1';
  const track = dark ? 'rgba(255,255,255,.08)' : '#EEF0F5';
  const field = dark ? 'rgba(255,255,255,.04)' : '#fff';
  const fieldLine = dark ? '#3A4358' : '#DCE0E8';
  const paper = dark ? '#161C2A' : '#fff';
  const page = dark ? '#0E1320' : '#F5F6FA';
  // Soft, layered shadows: cards float a little instead of sitting flat on the page.
  const shadowSm = dark ? '0 1px 2px rgba(0,0,0,.4)' : '0 1px 2px rgba(16,24,40,.04), 0 1px 3px rgba(16,24,40,.06)';
  const shadowMd = dark ? '0 12px 24px -6px rgba(0,0,0,.55)' : '0 4px 6px -2px rgba(16,24,40,.05), 0 12px 24px -6px rgba(16,24,40,.10)';
  const shadowLg = dark ? '0 24px 48px -12px rgba(0,0,0,.7)' : '0 24px 48px -12px rgba(16,24,40,.22)';
  const soft = (c, a = 0.12) => alpha(c, a);
  const chipText = (light, darkText) => (dark ? darkText : light);
  return createTheme({
    direction,
    palette: {
      mode,
      primary: { main, light: lighten(main, 0.25), dark: darken(main, 0.2), contrastText: '#fff' },
      // "secondary" is the sidebar colour; on a dark page it would be unreadable as text, so it turns light there.
      secondary: { main: dark ? '#C9D2E3' : sidebarColor(sidebarKey), contrastText: dark ? '#0E1320' : '#fff' },
      success: { main: '#22A06B' },
      warning: { main: '#F5A623' },
      error: { main: '#E5484D' },
      background: { default: page, paper },
      text: { primary: ink, secondary: dark ? '#9AA4B8' : '#667085' },
      divider: line,
    },
    shape: { borderRadius: 12 },
    typography: {
      fontFamily: FONTS,
      h4: { fontWeight: 800, letterSpacing: '-0.02em' },
      h5: { fontWeight: 800, letterSpacing: '-0.02em' },
      h6: { fontWeight: 700, letterSpacing: '-0.01em' },
      subtitle1: { fontWeight: 600 },
      body2: { lineHeight: 1.5 },
      button: { textTransform: 'none', fontWeight: 600, letterSpacing: 0 },
    },
    components: {
      MuiButton: {
        defaultProps: { disableElevation: true },
        styleOverrides: {
          root: { borderRadius: 10, transition: 'transform .15s ease, box-shadow .2s ease, background-color .2s ease', '&:active': { transform: 'scale(.98)' } },
          containedPrimary: {
            backgroundImage: `linear-gradient(135deg, ${lighten(main, 0.08)} 0%, ${main} 55%, ${darken(main, 0.12)} 100%)`,
            boxShadow: `0 6px 14px -4px ${alpha(main, 0.55)}`,
            '&:hover': { boxShadow: `0 10px 20px -6px ${alpha(main, 0.65)}`, transform: 'translateY(-1px)' },
            '&.Mui-disabled': { backgroundImage: 'none' },
          },
          outlined: { borderColor: dark ? '#3A4358' : '#D5DAE3', color: ink, '&:hover': { borderColor: main, backgroundColor: soft(main, 0.06) } },
          text: { '&:hover': { backgroundColor: soft(main, 0.08) } },
        },
      },
      MuiIconButton: { styleOverrides: { root: { transition: 'background-color .15s, color .15s', '&:hover': { backgroundColor: soft(main, 0.1), color: dark ? lighten(main, 0.3) : main } } } },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            borderRadius: 10, backgroundColor: field, transition: 'box-shadow .2s ease',
            '& .MuiOutlinedInput-notchedOutline': { borderColor: fieldLine },
            '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: dark ? '#56627C' : '#B5BCCB' },
            '&.Mui-focused': { boxShadow: `0 0 0 4px ${alpha(main, 0.14)}` },
            '&.Mui-focused .MuiOutlinedInput-notchedOutline': { borderColor: main, borderWidth: 1.5 },
          },
        },
      },
      MuiPaper: {
        styleOverrides: {
          root: { backgroundImage: 'none' },
          rounded: { borderRadius: 16 },
          elevation1: { boxShadow: shadowSm, border: `1px solid ${line}` },
          elevation8: { boxShadow: shadowMd },
          elevation16: { boxShadow: shadowLg },
        },
      },
      MuiTableContainer: { styleOverrides: { root: { borderRadius: 16, boxShadow: shadowSm, border: `1px solid ${line}` } } },
      MuiTableHead: {
        styleOverrides: {
          root: {
            '& .MuiTableCell-head': {
              backgroundColor: dark ? alpha(main, 0.16) : lighten(main, 0.93), color: dark ? lighten(main, 0.55) : darken(main, 0.35), fontWeight: 700, fontSize: 12, textTransform: 'uppercase', letterSpacing: '.06em',
              borderBottom: `1px solid ${alpha(main, 0.25)}`, whiteSpace: 'nowrap',
            },
          },
        },
      },
      MuiTableRow: {
        styleOverrides: {
          root: {
            transition: 'background-color .15s ease',
            '&.MuiTableRow-hover:hover': { backgroundColor: alpha(main, dark ? 0.09 : 0.05) },
            '&:last-child td, &:last-child th': { borderBottom: 0 },
          },
        },
      },
      MuiTableCell: { styleOverrides: { root: { borderBottom: `1px solid ${dark ? 'rgba(255,255,255,.07)' : alpha('#101828', 0.06)}`, paddingTop: 12, paddingBottom: 12 } } },
      MuiChip: {
        styleOverrides: {
          root: { fontWeight: 600, borderRadius: 8 },
          filledPrimary: { backgroundColor: soft(main, 0.16), color: dark ? lighten(main, 0.5) : darken(main, 0.3) },
          filledSuccess: { backgroundColor: soft('#22A06B', 0.16), color: chipText('#14724A', '#6EDBA8') },
          filledError: { backgroundColor: soft('#E5484D', 0.14), color: chipText('#B42318', '#FF9A9E') },
          filledWarning: { backgroundColor: soft('#F5A623', 0.2), color: chipText('#9A5B00', '#FFD08A') },
          filledDefault: { backgroundColor: track, color: dark ? '#C5CCDA' : '#475467' },
        },
      },
      MuiDialog: { styleOverrides: { paper: { borderRadius: 20, boxShadow: shadowLg, border: dark ? `1px solid ${line}` : 'none', backgroundColor: dark ? '#1B2232' : '#fff' } } },
      MuiDialogTitle: { styleOverrides: { root: { fontWeight: 800, letterSpacing: '-0.01em', paddingTop: 20 } } },
      MuiDialogActions: { styleOverrides: { root: { padding: '12px 24px 20px', gap: 4 } } },
      MuiDrawer: { styleOverrides: { paper: { boxShadow: shadowLg } } },
      MuiTabs: { styleOverrides: { indicator: { height: 3, borderRadius: 3 } } },
      MuiTab: { styleOverrides: { root: { textTransform: 'none', fontWeight: 600 } } },
      MuiTooltip: { styleOverrides: { tooltip: { backgroundColor: dark ? '#2A3347' : '#1F2A3C', color: '#fff', borderRadius: 8, fontSize: 12, fontWeight: 500, padding: '6px 10px' } } },
      MuiAlert: { styleOverrides: { root: { borderRadius: 12 } } },
      MuiSwitch: { styleOverrides: { track: { borderRadius: 20 } } },
      MuiCssBaseline: {
        styleOverrides: {
          // Colours the screens share through CSS variables, so they follow light / dark without extra code.
          ':root': { colorScheme: mode, '--line': line, '--track': track, '--topbar': dark ? 'rgba(14,19,32,.82)' : 'rgba(255,255,255,.82)', '--soft-bg': dark ? 'rgba(255,255,255,.05)' : '#F2F4F7' },
          body: {
            backgroundColor: page,
            backgroundImage: `radial-gradient(900px 420px at 100% -80px, ${alpha(main, dark ? 0.14 : 0.09)}, transparent 70%), radial-gradient(700px 360px at 0% 110%, ${alpha(main, dark ? 0.08 : 0.05)}, transparent 70%)`,
            backgroundAttachment: 'fixed',
            WebkitFontSmoothing: 'antialiased',
          },
          // Arrows and chevrons point the other way when the page reads right to left.
          ...(direction === 'rtl' ? { '[data-testid="NavigateNextIcon"], [data-testid="ChevronLeftIcon"], [data-testid="ChevronRightIcon"], [data-testid="ArrowForwardIcon"], [data-testid="ArrowBackIcon"]': { transform: 'scaleX(-1)' } } : {}),
          '@keyframes riseIn': { from: { opacity: 0, transform: 'translateY(10px)' }, to: { opacity: 1, transform: 'none' } },
          '@media (prefers-reduced-motion: reduce)': { '*': { animation: 'none !important', transition: 'none !important' } },
          '*': { scrollbarWidth: 'thin', scrollbarColor: `${dark ? 'rgba(255,255,255,0.25)' : 'rgba(0,0,0,0.22)'} transparent` },
          '*::-webkit-scrollbar': { width: 6, height: 6 },
          '*::-webkit-scrollbar-track': { background: 'transparent' },
          '*::-webkit-scrollbar-thumb': { backgroundColor: dark ? 'rgba(255,255,255,0.25)' : 'rgba(0,0,0,0.22)', borderRadius: 4 },
        },
      },
    },
  });
}

// A soft wash of the accent colour for highlighted rows, notes and chosen options.
export const tint = (theme) => alpha(theme.palette.primary.main, 0.1);

export default buildTheme(DEFAULT_ACCENT);
