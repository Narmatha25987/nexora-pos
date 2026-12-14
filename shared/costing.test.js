import test from 'node:test';
import assert from 'node:assert/strict';
import { lineCost, recipeRowError } from './costing.js';

test('yield gives gross, waste and cost', () => {
  assert.deepEqual(lineCost({ standardQty: 90, yieldPercent: 90 }, 0.5), { gross: 100, waste: 10, cost: 50 });
  assert.deepEqual(lineCost({ standardQty: 300, yieldPercent: 100 }, 0.00059), { gross: 300, waste: 0, cost: 0.177 });
});

test('recipe rows are checked', () => {
  const ok = { standardQty: 30, minQty: 30, maxQty: 70, stepQty: 10, stepPrice: 15, yieldPercent: 100 };
  assert.equal(recipeRowError(ok), '');
  for (const bad of [{ maxQty: 65 }, { minQty: 40 }, { stepQty: 0 }, { yieldPercent: 0 }, { stepPrice: '' }]) {
    assert.notEqual(recipeRowError({ ...ok, ...bad }), '');
  }
});
