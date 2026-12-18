import { t } from './i18n.js';
import { clearSession, getToken } from './auth.js';

export async function api(url, options = {}) {
  const token = getToken();
  const response = await fetch(url, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });
  const body = await response.json().catch(() => null);
  // A rejected token means the login has expired or the account was switched off: go back to the login page.
  if (response.status === 401 && token) {
    clearSession();
    window.dispatchEvent(new Event('auth:expired'));
  }
  if (!response.ok || body === null) throw new Error(t(body?.error || 'Cannot reach the backend. Is it running?'));
  return body;
}
