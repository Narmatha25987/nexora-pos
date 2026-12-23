// Price rules used by BOTH the screen and the server, so the two can never disagree.
// All maths in whole minor units (baisa; 1 OMR = 1000 baisa).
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

/**
 * Adds the chosen modifier options (size, extras...) to a priced item. groups: [{id,name,required,multiple,maxSelect,options:[{id,name,price}]}].
 * Each choice becomes a change line so it prints wherever ingredient changes do. strict: false skips the "must pick" rules (for previews).
 */
export function applyModifiers(priced, groups = [], chosenIds = [], decimals, { strict = true } = {}) {
  const wanted = new Set((chosenIds || []).map(Number));
  let extra = 0;
  const added = [];
  for (const group of groups) {
    const picked = group.options.filter((o) => wanted.has(o.id));
    const limit = group.multiple ? group.maxSelect : 1;
    if (strict && group.required && picked.length === 0) throw new Error(`Choose ${group.name}.`);
    if (limit > 0 && picked.length > limit) throw new Error(`${group.name}: choose at most ${limit}.`);
    for (const o of picked) {
      wanted.delete(o.id);
      const charge = toMinor(o.price, decimals);
      extra += charge;
      // recipeItemId is only a unique key here; it is text, so stock never mistakes it for an ingredient.
      added.push({ recipeItemId: `m${o.id}`, optionId: o.id, group: group.name, name: o.name, standardQty: 0, finalQty: 1, charge: fromMinor(charge, decimals) });
    }
  }
  if (wanted.size) throw new Error('A chosen option is no longer available.');
  return { changes: [...priced.changes, ...added], unitPrice: fromMinor(toMinor(priced.unitPrice, decimals) + extra, decimals) };
}

/** Price of one item with its ingredient changes and modifier choices. */
export const priceItem = (product, quantities, modifierIds, decimals, options) => applyModifiers(
  customize(product.price, product.recipe, quantities, decimals), product.modifierGroups, modifierIds, decimals, options,
);
/** Does the till need to ask anything before adding this product? */
export const hasChoices = (product) => product.recipe.length > 0 || (product.modifierGroups || []).length > 0;

export function describeChange(c) {
  if (c.optionId) return `${c.group}: ${c.name}`;
  if (c.finalQty === 0) return `NO ${c.name}`;
  if (c.standardQty === 0) return `Add ${c.name} ${c.finalQty} ${c.unit}`;
  if (c.finalQty > c.standardQty) return `Extra ${c.name} +${+(c.finalQty - c.standardQty).toFixed(3)} ${c.unit}`;
  return `Less ${c.name} (${c.finalQty} ${c.unit})`;
}

/**
 * promo / points (optional, in money) are offer and loyalty-points discounts taken off first; the manual discount %
 * then applies to what is left and tax is charged on the final amount. Without them this is the plain total.
 * extra.amount is a fixed money discount used instead of the %; it never goes below zero for the bill.
 */
export function cartTotals(lines, discountPercent, taxPercent, decimals, extra) {
  const subtotal = lines.reduce((sum, l) => sum + toMinor(l.unitPrice, decimals) * l.qty, 0);
  const promo = Math.min(subtotal, Math.max(0, toMinor(extra?.promo || 0, decimals)));
  const points = Math.min(subtotal - promo, Math.max(0, toMinor(extra?.points || 0, decimals)));
  const pct = Math.min(100, Math.max(0, Number(discountPercent) || 0));
  const amountOff = Math.max(0, toMinor(extra?.amount || 0, decimals));
  const discount = pct > 0 ? Math.round(((subtotal - promo) * pct) / 100) : Math.min(subtotal - promo, amountOff);
  const taxable = subtotal - promo - discount - points;
  const tax = Math.round((taxable * taxPercent) / 100);
  const back = (v) => fromMinor(v, decimals);
  return {
    subtotal: back(subtotal), discount: back(discount), tax: back(tax), total: back(taxable + tax),
    ...(extra ? { promo: back(promo), points: back(points) } : {}),
  };
}

/** A product is sold out when an ingredient it cannot do without is unavailable. */
export const soldOut = (recipe) => recipe.some((r) => r.available === false && r.minQty > 0);
/** Marked sold out at the till, or missing an ingredient it needs. */
export const productSoldOut = (product) => Boolean(product.isSoldOut) || soldOut(product.recipe);
/** Starting quantities: unavailable removable ingredients are already taken out. */
export const defaultQuantities = (recipe) => Object.fromEntries(
  recipe.filter((r) => r.available === false && r.standardQty > 0 && r.minQty === 0).map((r) => [r.id, 0]),
);

export const NEXT_STATUS = { NEW: 'IN_PREPARATION', IN_PREPARATION: 'READY', READY: 'COMPLETED' };
export const canMove = (from, to) => NEXT_STATUS[from] === to || (to === 'CANCELLED' && ['HELD', 'NEW', 'IN_PREPARATION'].includes(from));
export const STATUS_LABEL = { HELD: 'On hold', NEW: 'New', IN_PREPARATION: 'In preparation', READY: 'Ready', COMPLETED: 'Completed', CANCELLED: 'Cancelled' };

export const PAYMENT_METHODS = [
  { key: 'cash', label: 'Cash', color: '#22A06B' },
  { key: 'card', label: 'Card', color: '#2563EB' },
  { key: 'wallet', label: 'Wallet', color: '#F5A623' },
  { key: 'credit', label: 'Credit', color: '#E5484D' },
];

/** Billed = a payment mode is recorded. Credit is billed but still owed. */
export const amountOwed = (o) => !['HELD', 'CANCELLED'].includes(o.status) && (!o.payment || o.payment.method === 'credit');

/** Cash can be more than the bill (change is returned); Card/Wallet are exactly the bill; Credit takes nothing now. */
export function checkPayment(total, method, received, decimals) {
  if (!PAYMENT_METHODS.some((m) => m.key === method)) throw new Error('Select a payment method.');
  if (method === 'credit') return { received: 0, change: 0 };
  if (method !== 'cash') return { received: total, change: 0 };
  const short = toMinor(total, decimals) - toMinor(received || 0, decimals);
  if (!(Number(received) >= 0) || short > 0) throw new Error('Received amount cannot be less than the total.');
  return { received: Number(received), change: fromMinor(-short, decimals) };
}

/**
 * Split payment: parts = [{ method, amount, reference }] with cash, card or wallet (never credit).
 * The parts must cover the bill. Only cash can be more than the bill, and the change comes back out of the cash part.
 * Returns the parts as money that really stays (cash net of change), plus what was received and the change.
 */
export function checkSplit(total, parts, decimals) {
  if (!Array.isArray(parts) || parts.length < 2 || parts.length > 5) throw new Error('A split payment needs 2 to 5 parts.');
  let paid = 0;
  const clean = parts.map((p) => {
    if (!['cash', 'card', 'wallet'].includes(p?.method)) throw new Error('A split payment can use cash, card or wallet only.');
    const minor = toMinor(p.amount, decimals);
    if (!Number.isFinite(minor) || minor <= 0) throw new Error('Every part needs an amount more than 0.');
    paid += minor;
    return { method: p.method, minor, reference: String(p.reference || '').trim().slice(0, 120) };
  });
  const due = toMinor(total, decimals);
  if (paid < due) throw new Error('The parts do not cover the bill yet.');
  const change = paid - due;
  const cashMinor = clean.filter((p) => p.method === 'cash').reduce((t, p) => t + p.minor, 0);
  if (change > cashMinor) throw new Error('Only cash can be more than the bill.');
  let giveBack = change; // taken off the cash parts
  const net = clean.map((p) => {
    let minor = p.minor;
    if (p.method === 'cash' && giveBack > 0) { const cut = Math.min(giveBack, minor); minor -= cut; giveBack -= cut; }
    return { method: p.method, amount: fromMinor(minor, decimals), reference: p.reference };
  }).filter((p) => p.amount > 0);
  return { parts: net, received: fromMinor(paid, decimals), change: fromMinor(change, decimals) };
}
