// Languages and the t() function used all over the screens.
//
//   t('Save')                          -> the text in the chosen language (English when there is no translation yet)
//   t('Order #{0} sent', [order.number]) -> {0}, {1} ... are filled from the list, so each language can reorder them
//
// The English text itself is the key. Translations live in ./translations/ (one row per text:
// [English, Arabic, Hindi]). To add a text: write it with t() in the screen and add a row there.
// Changing the language re-renders the whole app from main.jsx, so t() can be a plain function (no hooks).
import { createContext, useContext } from 'react';
import { ROLES } from '../../shared/permissions.js';
import { DICT } from './translations/index.js';

export const LANGUAGES = [
  { code: 'en', native: 'English', short: 'EN', dir: 'ltr', locale: 'en-GB' },
  { code: 'ar', native: 'العربية', short: 'ع', dir: 'rtl', locale: 'ar-u-nu-latn' }, // Latin digits keep amounts and receipts easy to compare
  { code: 'hi', native: 'हिन्दी', short: 'हि', dir: 'ltr', locale: 'hi-IN-u-nu-latn' },
];
export const DEFAULT_LANG = 'en';
const KEY = 'touchpos.lang';
const find = (code) => LANGUAGES.find((l) => l.code === code) || LANGUAGES[0];

function loadLang() {
  try { return find(localStorage.getItem(KEY)).code; } catch { return DEFAULT_LANG; }
}
let current = loadLang();

function applyToDocument() {
  const lang = find(current);
  document.documentElement.lang = lang.code;
  document.documentElement.dir = lang.dir;
}
if (typeof document !== 'undefined') applyToDocument();

export const getLang = () => current;
export const getDir = () => find(current).dir;
export function setLang(code) {
  current = find(code).code;
  try { localStorage.setItem(KEY, current); } catch { /* storage blocked: lasts until the page closes */ }
  applyToDocument();
}

const squash = (s) => String(s).replace(/\s+/g, ' ').trim();

export function t(key, vars) {
  if (key == null || key === '') return key ?? '';
  if (typeof key !== 'string') return key;
  const k = squash(key);
  const text = (current !== 'en' && DICT[current]?.[k]) || k;
  return vars ? text.replace(/\{(\d+)\}/g, (m, i) => (vars[i] ?? '')) : text;
}

// Dates and numbers in the chosen language (digits stay 0-9).
export const locale = () => find(current).locale;

// Payment methods and roles come from the server as codes.
const PAY = { cash: 'Cash', card: 'Card', wallet: 'Wallet', credit: 'Credit', split: 'Split' };
export const payLabel = (method) => t(PAY[method] || method);
export const roleLabel = (role) => t(ROLES.find((r) => r.key === role)?.label || String(role || '').toLowerCase().replace(/_/g, ' '));

// Lets main.jsx re-render when the language changes, and lets screens read the current direction.
export const I18nContext = createContext({ lang: DEFAULT_LANG, dir: 'ltr', setLanguage: () => {} });
export const useI18n = () => useContext(I18nContext);
