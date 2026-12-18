// Offer rules, used by the server (when an order is saved) and for the live preview on the POS screen.
// Pure functions in whole minor units (baisa), like pricing.js. An offer only ever discounts the MENU price
// of an item (basePrice); paid extra ingredients are never discounted, so recipe pricing is untouched.
import { fromMinor, toMinor } from './pricing.js';

export const PROMO_TYPES = {
  PERCENT_DISCOUNT: 'Percent discount on products',
  FLAT_DISCOUNT: 'Flat amount off products',
  BUY_X_GET_Y: 'Buy X get Y free',
  MIN_BILL_DISCOUNT: 'Discount on a minimum bill',
  COUPON_DISCOUNT: 'Coupon code',
  HAPPY_HOURS: 'Happy hours',
  WEEKEND_OFFER: 'Weekend / day offer',
  CATEGORY_DISCOUNT: 'Category discount',
};
export const DAY_CODES = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

const num = (v) => Number(v || 0);
const pad = (n) => String(n).padStart(2, '0');
export const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const keyOf = (value) => (typeof value === 'string' ? value : new Date(value).toISOString()).slice(0, 10);

/** Switched on, and today (local date) is between the start and end dates, both included. */
export function isLive(promo, now = new Date()) {
  if (!promo.isActive) return false;
  const today = dayKey(now);
  return keyOf(promo.startDate) <= today && today <= keyOf(promo.endDate);
}

/**
 * promos: offers as plain numbers. lines: [{ key, productId, categoryId, qty, basePrice, unitPrice, isFree? }].
 * Returns { lineDiscounts: { [key]: money }, storewide, freeItems, promoDiscount, applied }.
 */
export function applyPromotions({ promos, lines, couponCode, now = new Date(), decimals = 3 }) {
  const live = (promos || []).filter((p) => isLive(p, now));
  const paid = lines.filter((l) => !l.isFree);
  const base = (l) => toMinor(l.basePrice, decimals) * l.qty;
  const bought = (productId) => paid.filter((l) => l.productId === productId).reduce((s, l) => s + l.qty, 0);
  const sums = new Map(); // promo id -> { promo, amount }
  const credit = (promo, amount) => {
    const row = sums.get(promo.id) || { promo, amount: 0 };
    row.amount += amount;
    sums.set(promo.id, row);
  };

  // 1) Product and category offers: each line gets the single biggest one.
  const lineDiscounts = {};
  let remaining = 0;
  for (const line of paid) {
    const baseMinor = base(line);
    let best = null;
    for (const promo of live) {
      let amount = 0;
      if (promo.type === 'PERCENT_DISCOUNT' || promo.type === 'FLAT_DISCOUNT') {
        const row = (promo.products || []).find((r) => Number(r.productId) === line.productId);
        if (!row) continue;
        if (promo.type === 'PERCENT_DISCOUNT') {
          amount = Math.round((baseMinor * Math.min(100, num(row.discountPercent ?? promo.discountPercent))) / 100);
        } else {
          const unit = Math.min(toMinor(row.discountAmount ?? promo.discountAmount ?? 0, decimals), toMinor(line.basePrice, decimals));
          amount = unit * line.qty;
        }
      } else if (promo.type === 'CATEGORY_DISCOUNT') {
        if (!promo.categoryId || Number(promo.categoryId) !== line.categoryId) continue;
        amount = Math.round((baseMinor * Math.min(100, num(promo.discountPercent))) / 100);
      }
      if (amount > 0 && (!best || amount > best.amount)) best = { promo, amount };
    }
    if (best) {
      lineDiscounts[line.key] = fromMinor(best.amount, decimals);
      credit(best.promo, best.amount);
    }
    remaining += baseMinor - (best?.amount || 0);
  }

  // 2) Bill offers: only the single biggest one applies, taken off the menu prices that are left.
  const fullSubtotal = paid.reduce((s, l) => s + toMinor(l.unitPrice, decimals) * l.qty, 0);
  const hhmm = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  const typed = String(couponCode || '').trim().toUpperCase();
  const share = (promo) => (num(promo.discountPercent) > 0
    ? Math.round((remaining * Math.min(100, num(promo.discountPercent))) / 100)
    : toMinor(promo.discountAmount || 0, decimals));
  let storewide = null;
  for (const promo of live) {
    let amount = 0;
    if (promo.type === 'MIN_BILL_DISCOUNT') {
      if (fullSubtotal >= toMinor(promo.minBillAmount || 0, decimals)) amount = share(promo);
    } else if (promo.type === 'COUPON_DISCOUNT') {
      if (typed && String(promo.couponCode || '').trim().toUpperCase() === typed) amount = share(promo);
    } else if (promo.type === 'WEEKEND_OFFER') {
      const days = String(promo.applicableDays || '').split(',').map((d) => d.trim().toUpperCase());
      if (days.includes(DAY_CODES[now.getDay()])) amount = share(promo);
    } else if (promo.type === 'HAPPY_HOURS') {
      if (promo.startTime && promo.endTime && promo.startTime <= hhmm && hhmm <= promo.endTime) amount = share(promo);
    }
    amount = Math.min(amount, remaining);
    if (amount > 0 && (!storewide || amount > storewide.amount)) storewide = { promo, amount };
  }
  if (storewide) credit(storewide.promo, storewide.amount);

  // 3) Buy X get Y: free items, every offer that matches.
  const freeItems = [];
  for (const promo of live.filter((p) => p.type === 'BUY_X_GET_Y')) {
    for (const row of promo.buyGetRows || []) {
      const buyQty = Number(row.buyQty);
      const multiple = buyQty > 0 ? Math.floor(bought(Number(row.buyProductId)) / buyQty) : 0;
      if (multiple > 0 && Number(row.getQty) > 0) {
        freeItems.push({ productId: Number(row.getProductId), qty: multiple * Number(row.getQty), promoId: promo.id, title: promo.title });
      }
    }
  }

  const total = [...sums.values()].reduce((s, r) => s + r.amount, 0);
  const applied = [...sums.values()].map((r) => ({ id: r.promo.id, title: r.promo.title, type: r.promo.type, amount: fromMinor(r.amount, decimals) }));
  for (const f of freeItems) applied.push({ id: f.promoId, title: f.title, type: 'BUY_X_GET_Y', amount: 0, freeQty: f.qty, freeProductId: f.productId });
  return {
    lineDiscounts, storewide: storewide ? { id: storewide.promo.id, title: storewide.promo.title, amount: fromMinor(storewide.amount, decimals) } : null,
    freeItems, promoDiscount: fromMinor(total, decimals), applied,
  };
}
