import React, { useEffect, useMemo, useState } from 'react';
import ReactDOM from 'react-dom/client';
import { CssBaseline, GlobalStyles, ThemeProvider } from '@mui/material';
import { api } from './api.js';
import { clearSession, loadSession, saveSession } from './auth.js';
import LoginPage from './pages/LoginPage.jsx';
import Shell from './Shell.jsx';
import { AccentContext, buildTheme, loadAccent, loadSidebar, saveAccent, saveSidebar } from './theme.js';

function Root() {
  const [session, setSession] = useState(loadSession);
  const userId = session?.user?.id;
  const [accent, setAccentState] = useState(() => loadAccent(userId));
  const [sidebar, setSidebarState] = useState(() => loadSidebar(userId));
  const theme = useMemo(() => buildTheme(accent, sidebar), [accent, sidebar]);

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

  const logout = () => { clearSession(); setSession(null); };
  return (
    <AccentContext.Provider value={{ accent, setAccent, sidebar, setSidebar }}>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <GlobalStyles styles={{ '#ticket': { display: 'none' }, '@media print': { 'body > *:not(#ticket)': { display: 'none !important' }, '#ticket': { display: 'block', width: '72mm', color: '#000' } } }} />
        {session
          ? <Shell user={session.user} onLogout={logout} />
          : <LoginPage onLogin={(next, remember) => { saveSession(next, remember); setSession(next); }} />}
      </ThemeProvider>
    </AccentContext.Provider>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(<Root />);
