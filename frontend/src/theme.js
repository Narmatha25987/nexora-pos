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

export const AccentContext = createContext({ accent: DEFAULT_ACCENT, setAccent: () => {}, sidebar: DEFAULT_SIDEBAR, setSidebar: () => {} });
export const useAccent = () => useContext(AccentContext);

export function buildTheme(accentKey = DEFAULT_ACCENT, sidebarKey = DEFAULT_SIDEBAR) {
  const main = accentColor(accentKey);
  return createTheme({
    palette: {
      primary: { main, contrastText: '#fff' },
      secondary: { main: sidebarColor(sidebarKey), contrastText: '#fff' },
      success: { main: '#22A06B' },
      warning: { main: '#F5A623' },
      error: { main: '#E5484D' },
      background: { default: '#F5F6F8', paper: '#fff' },
      text: { primary: '#1F2A3C', secondary: '#6B7280' },
      divider: '#E5E7EB',
    },
    shape: { borderRadius: 10 },
    typography: {
      fontFamily: '"Inter", "Roboto", "Helvetica", "Arial", sans-serif',
      h4: { fontWeight: 700 }, h5: { fontWeight: 700 }, h6: { fontWeight: 700 },
      button: { textTransform: 'none', fontWeight: 600 },
    },
    components: {
      MuiButton: { styleOverrides: { root: { borderRadius: 8 } } },
      MuiOutlinedInput: { styleOverrides: { root: { borderRadius: 8 } } },
      MuiPaper: { styleOverrides: { root: { backgroundImage: 'none' } } },
      MuiTableHead: {
        styleOverrides: {
          root: {
            '& .MuiTableCell-head': {
              backgroundColor: lighten(main, 0.88), color: darken(main, 0.45), fontWeight: 700, borderBottom: `2px solid ${main}`,
            },
          },
        },
      },
      MuiCssBaseline: {
        styleOverrides: {
          '*': { scrollbarWidth: 'thin', scrollbarColor: 'rgba(0,0,0,0.22) transparent' },
          '*::-webkit-scrollbar': { width: 6, height: 6 },
          '*::-webkit-scrollbar-track': { background: 'transparent' },
          '*::-webkit-scrollbar-thumb': { backgroundColor: 'rgba(0,0,0,0.22)', borderRadius: 4 },
        },
      },
    },
  });
}

// A soft wash of the accent colour for highlighted rows, notes and chosen options.
export const tint = (theme) => alpha(theme.palette.primary.main, 0.1);

export default buildTheme(DEFAULT_ACCENT);
