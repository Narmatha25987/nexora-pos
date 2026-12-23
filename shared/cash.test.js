import test from 'node:test';
import assert from 'node:assert/strict';
import { OMR_DENOMINATIONS, cashDifference, countCash, expectedCash, parseMoney, totalsByMethod } from './cash.js';

test('expected cash adds sales and pay ins and takes off pay outs', () => {
  assert.equal(expectedCash({ opening: 20, cashSales: 45.5, payIn: 5, payOut: 12.25 }), 58.25);
  assert.equal(expectedCash({}), 0);
  assert.equal(expectedCash({ opening: 0.1, cashSales: 0.2 }), 0.3, 'no floating point drift');
});

test('notes and coins add up exactly', () => {
  assert.equal(countCash({ 20: '2', 0.5: '3', 0.1: '1', 0.005: '7' }), 41.635);
  assert.equal(countCash({ 0.1: 1, 0.025: 8 }), 0.3);
  assert.equal(countCash({ 5: '', 1: undefined }), 0);
  assert.equal(countCash(Object.fromEntries([...OMR_DENOMINATIONS.notes, ...OMR_DENOMINATIONS.coins].map((v) => [v, 1]))), 86.69);
});

test('difference is counted minus expected', () => {
  assert.equal(cashDifference(57, 58.25), -1.25);
  assert.equal(cashDifference(60, 58.25), 1.75);
  assert.equal(cashDifference(58.25, 58.25), 0);
});

test('money input: zero is allowed for opening cash, bad values are not', () => {
  assert.equal(parseMoney('0'), 0);
  assert.equal(parseMoney(0), 0);
  assert.equal(parseMoney('12.5'), 12.5);
  assert.equal(parseMoney(''), null);
  assert.equal(parseMoney(null), null);
  assert.equal(parseMoney('abc'), null);
  assert.equal(parseMoney(-1), null);
  assert.equal(parseMoney(1.2345), null);
  assert.equal(parseMoney(true), null);
  assert.equal(parseMoney(0, { allowZero: false }), null);
});

test('totals by method: cancelled and unpaid orders are left out, credit is not cash', () => {
  const t = totalsByMethod([
    { paymentMethod: 'cash', total: 4.2, discount: 0.5, status: 'COMPLETED' },
    { paymentMethod: 'cash', total: 1.05, discount: 0, status: 'NEW' },
    { paymentMethod: 'card', total: 2, discount: 0, status: 'COMPLETED' },
    { paymentMethod: 'credit', total: 3, discount: 0, status: 'COMPLETED' },
    { paymentMethod: 'cash', total: 9, discount: 0, status: 'CANCELLED' },
    { paymentMethod: null, total: 7, status: 'NEW' },
  ]);
  assert.equal(t.cashSales, 5.25);
  assert.equal(t.byMethod.card.bills, 1);
  assert.equal(t.sales, 10.25);
  assert.equal(t.discounts, 0.5);
});

test('a split bill adds each part to its own method', () => {
  const t = totalsByMethod([
    { paymentMethod: 'split', paymentSplits: [{ method: 'cash', amount: 6 }, { method: 'card', amount: 4 }], total: 10, discount: 0, status: 'COMPLETED' },
    { paymentMethod: 'cash', total: 2, discount: 0, status: 'COMPLETED' },
  ]);
  assert.equal(t.sales, 12);
  assert.equal(t.cashSales, 8);
  assert.equal(t.byMethod.card.amount, 4);
});
