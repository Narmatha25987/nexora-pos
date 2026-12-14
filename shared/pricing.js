// Price rules used by BOTH the screen and the server, so the two can never disagree.
// All maths in whole minor units (paise / baisa).
export const toMinor = (amount, decimals) => Math.round(Number(amount) * 10 ** decimals);
export const fromMinor = (value, decimals) => value / 10 ** decimals;

const same = (a, b) => Math.abs(a - b) < 1e-6;

/** recipe: [{id,name,unit,standardQty,minQty,maxQty,stepQty,stepPrice}], quantities: { [recipeItemId]: finalQty } */
export function customize(basePrice, recipe, quantities, decimals) {
  let extra = 0;
  const changes = [];
  for (const id of Object.keys(quantities || {})) {
    if (!recipe.some((r) => String(r.id) === id)) throw new Error('That ingredient is not part of this recipe.');
  }
  for (const item of recipe) {
    const chosen = quantities?.[item.id];
    const qty = chosen === undefined ? item.standardQty : Number(chosen);
    if (item.available === false && qty > 0) throw new Error(`${item.name} is not available.`);
    if (same(qty, item.standardQty)) continue;
    const steps = (qty - item.standardQty) / item.stepQty;
    const allowed = qty >= item.minQty - 1e-6 && qty <= item.maxQty + 1e-6
      && (same(qty, 0) || same(steps, Math.round(steps)));
    if (!allowed) throw new Error(`${item.name}: that quantity is not allowed.`);
    const charge = qty > item.standardQty ? Math.round(steps) * toMinor(item.stepPrice, decimals) : 0;
    extra += charge;
    changes.push({
      recipeItemId: item.id, name: item.name, unit: item.unit,
      standardQty: item.standardQty, finalQty: qty, charge: fromMinor(charge, decimals),
    });
  }
  return { changes, unitPrice: fromMinor(toMinor(basePrice, decimals) + extra, decimals) };
}

export function describeChange(c) {
  if (c.finalQty === 0) return `NO ${c.name}`;
  if (c.standardQty === 0) return `Add ${c.name} ${c.finalQty} ${c.unit}`;
  if (c.finalQty > c.standardQty) return `Extra ${c.name} +${+(c.finalQty - c.standardQty).toFixed(3)} ${c.unit}`;
  return `Less ${c.name} (${c.finalQty} ${c.unit})`;
}

export function cartTotals(lines, discountPercent, taxPercent, decimals) {
  const subtotal = lines.reduce((sum, l) => sum + toMinor(l.unitPrice, decimals) * l.qty, 0);
  const pct = Math.min(100, Math.max(0, Number(discountPercent) || 0));
  const discount = Math.round((subtotal * pct) / 100);
  const tax = Math.round(((subtotal - discount) * taxPercent) / 100);
  const back = (v) => fromMinor(v, decimals);
  return { subtotal: back(subtotal), discount: back(discount), tax: back(tax), total: back(subtotal - discount + tax) };
}

/** A product is sold out when an ingredient it cannot do without is unavailable. */
export const soldOut = (recipe) => recipe.some((r) => r.available === false && r.minQty > 0);
/** Starting quantities: unavailable removable ingredients are already taken out. */
export const defaultQuantities = (recipe) => Object.fromEntries(
  recipe.filter((r) => r.available === false && r.standardQty > 0 && r.minQty === 0).map((r) => [r.id, 0]),
);

export const NEXT_STATUS = { NEW: 'IN_PREPARATION', IN_PREPARATION: 'READY', READY: 'COMPLETED' };
export const canMove = (from, to) => NEXT_STATUS[from] === to || (to === 'CANCELLED' && ['HELD', 'NEW', 'IN_PREPARATION'].includes(from));
export const STATUS_LABEL = { HELD: 'On hold', NEW: 'New', IN_PREPARATION: 'In preparation', READY: 'Ready', COMPLETED: 'Completed', CANCELLED: 'Cancelled' };

export const PAYMENT_METHODS = [
  { key: 'cash', label: 'Cash', color: '#22A06B' },
  { key: 'upi', label: 'UPI', color: '#8B5CF6' },
  { key: 'card', label: 'Card', color: '#2563EB' },
  { key: 'wallet', label: 'Wallet', color: '#F5A623' },
  { key: 'credit', label: 'Credit', color: '#E5484D' },
];

/** Billed = a payment mode is recorded. Credit is billed but still owed. */
export const amountOwed = (o) => !['HELD', 'CANCELLED'].includes(o.status) && (!o.payment || o.payment.method === 'credit');

/** Cash can be more than the bill (change is returned); UPI/Card/Wallet are exactly the bill; Credit takes nothing now. */
export function checkPayment(total, method, received, decimals) {
  if (!PAYMENT_METHODS.some((m) => m.key === method)) throw new Error('Select a payment method.');
  if (method === 'credit') return { received: 0, change: 0 };
  if (method !== 'cash') return { received: total, change: 0 };
  const short = toMinor(total, decimals) - toMinor(received || 0, decimals);
  if (!(Number(received) >= 0) || short > 0) throw new Error('Received amount cannot be less than the total.');
  return { received: Number(received), change: fromMinor(-short, decimals) };
}
