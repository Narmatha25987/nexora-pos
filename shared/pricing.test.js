import test from 'node:test';
import assert from 'node:assert/strict';
import { canMove, cartTotals, checkPayment, customize, defaultQuantities, describeChange, soldOut } from './pricing.js';

const recipe = [
  { id: 1, name: 'Flour', unit: 'g', standardQty: 100, minQty: 100, maxQty: 100, stepQty: 100, stepPrice: 0 },
  { id: 2, name: 'Butter', unit: 'g', standardQty: 30, minQty: 30, maxQty: 70, stepQty: 10, stepPrice: 15 },
  { id: 3, name: 'Chocolate Chips', unit: 'g', standardQty: 10, minQty: 0, maxQty: 30, stepQty: 10, stepPrice: 20 },
  { id: 4, name: 'Cheese', unit: 'g', standardQty: 0, minQty: 0, maxQty: 50, stepQty: 25, stepPrice: 30 },
];

test('extras are charged, removals are not', () => {
  const r = customize(160, recipe, { 2: 50, 3: 0, 4: 25 }, 2);
  assert.equal(r.unitPrice, 220);
  assert.deepEqual(r.changes.map(describeChange), ['Extra Butter +20 g', 'NO Chocolate Chips', 'Add Cheese 25 g']);
});

test('standard recipe has no changes', () => {
  assert.deepEqual(customize(160, recipe, {}, 2), { changes: [], unitPrice: 160 });
});

test('blocked quantities are rejected', () => {
  assert.throws(() => customize(160, recipe, { 1: 0 }, 2));
  assert.throws(() => customize(160, recipe, { 2: 35 }, 2));
  assert.throws(() => customize(160, recipe, { 4: 75 }, 2));
  assert.throws(() => customize(160, recipe, { 99: 1 }, 2));
});

test('totals, including 3 decimals', () => {
  assert.deepEqual(cartTotals([{ unitPrice: 160, qty: 2 }, { unitPrice: 190, qty: 1 }], 10, 5, 2),
    { subtotal: 510, discount: 51, tax: 22.95, total: 481.95 });
  assert.deepEqual(cartTotals([{ unitPrice: 1.125, qty: 3 }], 0, 5, 3), { subtotal: 3.375, discount: 0, tax: 0.169, total: 3.544 });
});

test('kitchen status moves forward only', () => {
  assert.ok(canMove('NEW', 'IN_PREPARATION'));
  assert.ok(!canMove('READY', 'NEW'));
  assert.ok(!canMove('COMPLETED', 'CANCELLED'));
});

test('unavailable ingredients', () => {
  const items = recipe.map((r) => (r.id === 3 ? { ...r, available: false } : r));
  assert.equal(soldOut(items), false);
  assert.deepEqual(defaultQuantities(items), { 3: 0 });
  assert.throws(() => customize(160, items, {}, 2), /not available/);
  assert.equal(customize(160, items, { 3: 0 }, 2).unitPrice, 160);
  assert.equal(soldOut(recipe.map((r) => ({ ...r, available: false }))), true);
});

test('payment amounts', () => {
  assert.deepEqual(checkPayment(183.75, 'cash', 200, 2), { received: 200, change: 16.25 });
  assert.deepEqual(checkPayment(183.75, 'card', 0, 2), { received: 183.75, change: 0 });
  assert.deepEqual(checkPayment(183.75, 'credit', 0, 2), { received: 0, change: 0 });
  assert.throws(() => checkPayment(183.75, 'cash', 100, 2));
  assert.throws(() => checkPayment(183.75, 'gold', 200, 2));
});

test('a fixed amount discount comes off before tax and never goes below zero', () => {
  assert.deepEqual(cartTotals([{ unitPrice: 2, qty: 2 }], 0, 5, 3, { amount: 0.5 }), { subtotal: 4, discount: 0.5, tax: 0.175, total: 3.675, promo: 0, points: 0 });
  assert.equal(cartTotals([{ unitPrice: 2, qty: 2 }], 0, 5, 3, { amount: 99 }).total, 0);
  assert.equal(cartTotals([{ unitPrice: 2, qty: 2 }], 10, 5, 3, { amount: 1 }).discount, 0.4, 'a percentage wins if both are given');
  assert.equal(cartTotals([{ unitPrice: 2, qty: 2 }], 0, 5, 3, { amount: 1, promo: 3.5 }).discount, 0.5, 'only what is left after offers');
});
