import React, { useEffect, useMemo, useState } from 'react';
import ReactDOM from 'react-dom/client';
import { CssBaseline, GlobalStyles, ThemeProvider } from '@mui/material';
import createCache from '@emotion/cache';
import { CacheProvider } from '@emotion/react';
import { prefixer } from 'stylis';
import rtlPlugin from 'stylis-plugin-rtl';
import { api } from './api.js';
import { clearSession, loadSession, saveSession } from './auth.js';
import LoginPage from './pages/LoginPage.jsx';
import Shell from './Shell.jsx';
import { AccentContext, ColorModeContext, buildTheme, loadAccent, loadMode, loadSidebar, resolveMode, saveAccent, saveMode, saveSidebar } from './theme.js';
import { I18nContext, getDir, getLang, setLang } from './i18n.js';

// Arabic is written right to left: its styles are mirrored with the rtl plugin, so margins, paddings and alignment flip by themselves.
const caches = { ltr: createCache({ key: 'mui' }), rtl: createCache({ key: 'muirtl', stylisPlugins: [prefixer, rtlPlugin] }) };

function Root() {
  const [session, setSession] = useState(loadSession);
  const userId = session?.user?.id;
  const [accent, setAccentState] = useState(() => loadAccent(userId));
  const [sidebar, setSidebarState] = useState(() => loadSidebar(userId));
  const [lang, setLangState] = useState(getLang);
  const [mode, setModeState] = useState(loadMode);
  const [systemDark, setSystemDark] = useState(() => window.matchMedia?.('(prefers-color-scheme: dark)').matches || false);
  const dir = getDir();
  const resolved = resolveMode(mode, systemDark);
  const theme = useMemo(() => buildTheme(accent, sidebar, resolved, dir), [accent, sidebar, resolved, dir]);
  // "Same as device" follows the device while the page is open.
  useEffect(() => {
    const query = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!query) return undefined;
    const change = (e) => setSystemDark(e.matches);
    query.addEventListener('change', change);
    return () => query.removeEventListener('change', change);
  }, []);
  // Changing the language re-renders everything from here, so every t() call picks up the new text.
  const setLanguage = (code) => { setLang(code); setLangState(code); };
  const setMode = (next) => { saveMode(next); setModeState(next); };

  // Each user gets their own colour when they log in.
  useEffect(() => { setAccentState(loadAccent(userId)); setSidebarState(loadSidebar(userId)); }, [userId]);
  const setAccent = (key) => { saveAccent(userId, key); setAccentState(key); };
  const setSidebar = (key) => { saveSidebar(userId, key); setSidebarState(key); };

  // api.js sends this when the server rejects the saved login.
  useEffect(() => {
    const expired = () => setSession(null);
    window.addEventListener('auth:expired', expired);
    return () => window.removeEventListener('auth:expired', expired);
  }, []);

  // Check the saved login once on start (role or account may have changed). A network error keeps the user in.
  useEffect(() => {
    if (!session) return;
    api('/api/auth/me').then((user) => setSession((s) => (s ? { ...s, user } : s))).catch(() => {});
  }, [Boolean(session)]);

  // Pick up a change an admin made to this person's role or permissions when they come back to the window.
  useEffect(() => {
    if (!session) return undefined;
    const refresh = () => { if (document.visibilityState === 'visible') api('/api/auth/me').then((user) => setSession((s) => (s ? { ...s, user } : s))).catch(() => {}); };
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    return () => { document.removeEventListener('visibilitychange', refresh); window.removeEventListener('focus', refresh); };
  }, [Boolean(session)]);

  const logout = () => { clearSession(); setSession(null); };
  return (
    <I18nContext.Provider value={{ lang, dir, setLanguage }}>
    <ColorModeContext.Provider value={{ mode, resolved, setMode }}>
    <AccentContext.Provider value={{ accent, setAccent, sidebar, setSidebar }}>
      <CacheProvider value={caches[dir]}>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <GlobalStyles styles={{ '#ticket': { display: 'none' }, '@media print': { 'body > *:not(#ticket)': { display: 'none !important' }, '#ticket': { display: 'block', width: '72mm', color: '#000' } } }} />
        {session
          ? <Shell user={session.user} onLogout={logout} />
          : <LoginPage onLogin={(next, remember) => { saveSession(next, remember); setSession(next); }} />}
      </ThemeProvider>
      </CacheProvider>
    </AccentContext.Provider>
    </ColorModeContext.Provider>
    </I18nContext.Provider>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(<Root />);
