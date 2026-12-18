// Loyalty points rules, used by the server when a bill is paid and by the payment screen for the preview.
import { fromMinor, toMinor } from './pricing.js';

const num = (v) => Number(v || 0);

/** Points a bill earns. billTotal is what the customer actually pays. Visit programs give the same points per bill. */
export function pointsEarned(program, billTotal) {
  if (!program || !(billTotal > 0)) return 0;
  if (program.earnPointsOn === 'visit') return Math.max(0, Math.round(num(program.pointsValue)));
  const raw = program.pointsType === 'percentage'
    ? (billTotal * num(program.pointsValue)) / 100
    : (billTotal * num(program.pointsValue)) / (num(program.billAmount) > 0 ? num(program.billAmount) : 1);
  return Math.max(0, Math.floor(+raw.toFixed(6)));
}

/** OMR worth of one point. */
export const pointValue = (program) => (num(program.redemptionPoints) > 0 ? num(program.redemptionAmount) / num(program.redemptionPoints) : 0);

/**
 * What redeeming `requested` points would give on a bill of `billTotal`. Throws a plain Error with the reason.
 * Returns { points, amount }: the points actually used (never more than the bill needs) and the discount they give.
 */
export function redemptionPreview(program, balance, requested, billTotal, decimals = 3) {
  const asked = Math.floor(num(requested));
  if (!(asked > 0)) return { points: 0, amount: 0 };
  if (!program || !program.allowPointsRedemption) throw new Error('Points cannot be redeemed right now.');
  if (asked > num(balance)) throw new Error(`The customer has only ${num(balance)} points.`);
  if (asked < num(program.minimumPointsRequired)) throw new Error(`At least ${program.minimumPointsRequired} points are needed to redeem.`);
  const rate = pointValue(program);
  if (!(rate > 0)) throw new Error('Points have no money value in the loyalty program.');
  let amount = toMinor(asked * rate, decimals);
  if (num(program.maximumDiscountPerBill) > 0) amount = Math.min(amount, toMinor(program.maximumDiscountPerBill, decimals));
  amount = Math.min(amount, toMinor(billTotal, decimals));
  const points = Math.min(asked, Math.ceil(fromMinor(amount, decimals) / rate - 1e-9));
  if (!(amount > 0) || !(points > 0)) throw new Error('These points give no discount on this bill.');
  return { points, amount: fromMinor(amount, decimals) };
}
