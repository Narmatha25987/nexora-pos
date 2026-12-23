// Cash drawer rules, shared by the server and the screens. All money is rounded to 3 decimals (OMR).
const r3 = (n) => Math.round((Number(n) || 0) * 1000) / 1000;

/** Cash that should be in the drawer: opening cash + cash sales + pay ins - pay outs. */
export const expectedCash = ({ opening = 0, cashSales = 0, payIn = 0, payOut = 0 }) => r3(r3(opening) + r3(cashSales) + r3(payIn) - r3(payOut));

/** counted - expected: negative is short, positive is over. */
export const cashDifference = (counted, expected) => r3(r3(counted) - r3(expected));

/** A typed money amount: a number with at most 3 decimals and not negative. Returns null when it is not valid. */
export function parseMoney(value, { allowZero = true } = {}) {
  if (value === '' || value === null || value === undefined || typeof value === 'boolean') return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0 || n > 1_000_000) return null;
  if (Math.abs(n * 1000 - Math.round(n * 1000)) > 1e-6) return null;
  if (!allowZero && n === 0) return null;
  return r3(n);
}

/** Omani notes and coins, in rials. */
export const OMR_DENOMINATIONS = { notes: [50, 20, 10, 5, 1, 0.5, 0.1], coins: [0.05, 0.025, 0.01, 0.005] };

/** Total of a drawer count: { [face value]: how many }. Added in baisa, so there is no rounding drift. */
export const countCash = (counts) => Object.entries(counts).reduce((sum, [value, n]) => sum + Math.round(Number(value) * 1000) * (Math.max(0, Math.floor(Number(n))) || 0), 0) / 1000;

/** Totals of paid orders by payment method. Cash is what goes into the drawer; credit is not money received. */
export function totalsByMethod(orders) {
  const byMethod = {};
  let sales = 0; let discounts = 0;
  for (const o of orders) {
    if (!o.paymentMethod || o.status === 'CANCELLED') continue;
    // A split bill adds each part to its own method; the bill itself is counted once in the sales.
    const parts = o.paymentMethod === "split" && Array.isArray(o.paymentSplits) && o.paymentSplits.length
      ? o.paymentSplits : [{ method: o.paymentMethod, amount: Number(o.total) }];
    for (const p of parts) {
      const row = (byMethod[p.method] ||= { bills: 0, amount: 0 });
      row.bills += 1; row.amount = r3(row.amount + Number(p.amount));
    }
    sales = r3(sales + Number(o.total)); discounts = r3(discounts + Number(o.discount || 0) + Number(o.promoDiscount || 0));
  }
  return { byMethod, sales, discounts, cashSales: byMethod.cash?.amount || 0 };
}
