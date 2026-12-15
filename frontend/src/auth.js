// The login is kept in localStorage when "Remember me" is ticked, otherwise only until the tab is closed.
const KEY = 'touchpos.session';

export function loadSession() {
  try {
    const raw = localStorage.getItem(KEY) ?? sessionStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveSession(session, remember) {
  clearSession();
  try { (remember ? localStorage : sessionStorage).setItem(KEY, JSON.stringify(session)); } catch { /* storage blocked: stay logged in for this page only */ }
}

export function clearSession() {
  try { localStorage.removeItem(KEY); sessionStorage.removeItem(KEY); } catch { /* ignore */ }
}

export const getToken = () => loadSession()?.token || null;
export const canEditMasters = (user) => ['ADMIN', 'MANAGER'].includes(user?.role);
export const isAdmin = (user) => user?.role === 'ADMIN';
