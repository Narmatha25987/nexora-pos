import test from 'node:test';
import assert from 'node:assert/strict';
import { applyPromotions, isLive } from './promotions.js';
import { pointsEarned, redemptionPreview } from './loyalty.js';
import { cartTotals } from './pricing.js';

const now = new Date(2026, 11, 18, 15, 30); // Fri 18 Dec 2026, 15:30
const base = { isActive: true, startDate: '2026-12-01T00:00:00.000Z', endDate: '2026-12-31T00:00:00.000Z' };
const lines = [
  { key: 'a', productId: 1, categoryId: 10, qty: 2, basePrice: 1.2, unitPrice: 1.5 }, // 0.3 paid extras per item
  { key: 'b', productId: 2, categoryId: 20, qty: 1, basePrice: 0.9, unitPrice: 0.9 },
];
const run = (promos, extra = {}) => applyPromotions({ promos, lines, now, ...extra });

test('offer dates include the first and last day', () => {
  assert.ok(isLive(base, now));
  assert.ok(!isLive({ ...base, isActive: false }, now));
  assert.ok(!isLive({ ...base, endDate: '2026-12-17T00:00:00.000Z' }, now));
  assert.ok(isLive({ ...base, endDate: '2026-12-18T00:00:00.000Z' }, now));
});

test('percent offer discounts the menu price only, never the extras', () => {
  const r = run([{ ...base, id: 1, title: '10% off', type: 'PERCENT_DISCOUNT', products: [{ productId: 1, discountPercent: 10 }] }]);
  assert.equal(r.lineDiscounts.a, 0.24); // 10% of 2 x 1.200, not of 2 x 1.500
  assert.equal(r.promoDiscount, 0.24);
});

test('the biggest offer wins on a line; category offers work', () => {
  const r = run([
    { ...base, id: 1, title: 'P', type: 'PERCENT_DISCOUNT', products: [{ productId: 1, discountPercent: 10 }] },
    { ...base, id: 2, title: 'C', type: 'CATEGORY_DISCOUNT', categoryId: 10, discountPercent: 25 },
  ]);
  assert.equal(r.lineDiscounts.a, 0.6);
  assert.deepEqual(r.applied.map((a) => a.title), ['C']);
});

test('flat offer is per item and cannot exceed the price', () => {
  const r = run([{ ...base, id: 1, title: 'F', type: 'FLAT_DISCOUNT', products: [{ productId: 2, discountAmount: 5 }] }]);
  assert.equal(r.lineDiscounts.b, 0.9);
});

test('coupon needs the typed code; min bill needs the bill amount', () => {
  const coupon = { ...base, id: 1, title: 'CPN', type: 'COUPON_DISCOUNT', couponCode: 'SAVE', discountAmount: 0.5 };
  assert.equal(run([coupon]).promoDiscount, 0);
  assert.equal(run([coupon], { couponCode: ' save ' }).promoDiscount, 0.5);
  const min = { ...base, id: 2, title: 'MIN', type: 'MIN_BILL_DISCOUNT', minBillAmount: 5, discountAmount: 1 };
  assert.equal(run([min]).promoDiscount, 0);
  assert.equal(run([{ ...min, minBillAmount: 3.9 }]).promoDiscount, 1);
});

test('only the best bill offer applies; happy hours and weekend days are checked', () => {
  const happy = { ...base, id: 1, title: 'HH', type: 'HAPPY_HOURS', startTime: '15:00', endTime: '17:00', discountPercent: 10 };
  const weekend = { ...base, id: 2, title: 'WK', type: 'WEEKEND_OFFER', applicableDays: 'FRI,SAT', discountPercent: 20 };
  const r = run([happy, weekend]);
  assert.equal(r.storewide.title, 'WK');
  assert.equal(r.promoDiscount, 0.66); // 20% of 3.300
  assert.equal(run([{ ...happy, startTime: '16:00' }]).promoDiscount, 0);
  assert.equal(run([{ ...weekend, applicableDays: 'MON' }]).promoDiscount, 0);
});

test('buy X get Y gives whole multiples free', () => {
  const r = run([{ ...base, id: 1, title: 'B2G1', type: 'BUY_X_GET_Y', buyGetRows: [{ buyProductId: 1, buyQty: 2, getProductId: 2, getQty: 1 }] }]);
  assert.deepEqual(r.freeItems.map((f) => [f.productId, f.qty]), [[2, 1]]);
  assert.equal(r.promoDiscount, 0);
});

test('totals: offers first, then manual %, then points, tax last; plain totals unchanged', () => {
  const l = [{ unitPrice: 10, qty: 1 }];
  assert.deepEqual(cartTotals(l, 10, 5, 3), { subtotal: 10, discount: 1, tax: 0.45, total: 9.45 });
  const t = cartTotals(l, 10, 5, 3, { promo: 2, points: 1 });
  assert.deepEqual(t, { subtotal: 10, discount: 0.8, tax: 0.31, total: 6.51, promo: 2, points: 1 });
});

test('points earned', () => {
  assert.equal(pointsEarned({ earnPointsOn: 'total-bill', pointsType: 'fixed', pointsValue: 10, billAmount: 1 }, 4.55), 45);
  assert.equal(pointsEarned({ earnPointsOn: 'total-bill', pointsType: 'percentage', pointsValue: 5 }, 12), 0);
  assert.equal(pointsEarned({ earnPointsOn: 'total-bill', pointsType: 'percentage', pointsValue: 5 }, 24), 1);
  assert.equal(pointsEarned({ earnPointsOn: 'visit', pointsValue: 10 }, 0.5), 10);
  assert.equal(pointsEarned({ earnPointsOn: 'visit', pointsValue: 10 }, 0), 0);
});

test('redeeming points', () => {
  const program = { allowPointsRedemption: true, redemptionPoints: 100, redemptionAmount: 1, minimumPointsRequired: 50, maximumDiscountPerBill: 0 };
  assert.deepEqual(redemptionPreview(program, 500, 150, 10), { points: 150, amount: 1.5 });
  assert.deepEqual(redemptionPreview(program, 500, 400, 2.5), { points: 250, amount: 2.5 }); // only what the bill needs
  assert.deepEqual(redemptionPreview({ ...program, maximumDiscountPerBill: 1 }, 500, 400, 10), { points: 100, amount: 1 });
  assert.throws(() => redemptionPreview(program, 100, 150, 10), /only 100/);
  assert.throws(() => redemptionPreview(program, 500, 20, 10), /At least 50/);
  assert.equal(redemptionPreview(program, 500, 0, 10).points, 0);
});
