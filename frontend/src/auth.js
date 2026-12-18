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

// What this person may do comes from the server (shared/permissions.js); the screen only follows it.
// Returns a checker: can('orders.pay'). The server still refuses anything the person is not allowed to do.
export const permissionChecker = (user) => {
  const granted = new Set(user?.permissions || []);
  return (key) => granted.has(key);
};
export const can = (user, key) => (user?.permissions || []).includes(key);
