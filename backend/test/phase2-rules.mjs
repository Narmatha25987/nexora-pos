// Rules of the Phase 2 masters that need no database: the checks on what a screen sends.
import assert from 'node:assert/strict';
import { checkParent, groupData, outletData, supplierData, unitData } from '../src/phase2.js';
import { BadRequest } from '../src/errors.js';

const bad = (fn, message) => assert.throws(fn, (e) => e instanceof BadRequest && (!message || e.message.includes(message)));

// outlets
assert.deepEqual(outletData({ code: ' dxb-1 ', name: 'Dubai Mall', phone: '' }), { code: 'DXB-1', name: 'Dubai Mall', address: null, phone: null });
bad(() => outletData({ code: 'A B', name: 'x' }), 'letters, numbers');
bad(() => outletData({ code: '', name: 'x' }));

// units: the base unit always has factor 1
assert.equal(unitData({ code: 'kg', name: 'Kilogram', kind: 'weight', factor: 1000 }).factor, 1000);
assert.equal(unitData({ code: 'g', name: 'Gram', kind: 'WEIGHT', factor: 5, isBase: true }).factor, 1);
bad(() => unitData({ code: 'x', name: 'x', kind: 'WEIGHT', factor: 0 }), 'more than 0');
bad(() => unitData({ code: 'x', name: 'x', kind: 'SPEED' }), 'what the unit measures');

// suppliers
assert.equal(supplierData({ code: 'sup-9', name: 'Al Noor', email: 'a@b.co', paymentTermsDays: '30' }).paymentTermsDays, 30);
bad(() => supplierData({ code: 'S', name: 'N', email: 'nope' }), 'valid email');
bad(() => supplierData({ code: 'S', name: 'N', paymentTermsDays: 500 }), '0 to 365');

// modifier groups
const ok = groupData({ name: 'Extras', options: [{ name: 'Cheese', price: '0.5' }, { name: 'Egg', price: 0.3, isActive: false }], productIds: ['3', 3, 'x', 4] });
assert.deepEqual(ok.productIds, [3, 4]);
assert.equal(ok.options[0].price, 0.5);
assert.equal(groupData({ name: 'Size', multiple: false, maxSelect: 9, options: [{ name: 'L' }] }).data.maxSelect, 1);
bad(() => groupData({ name: 'X', options: [] }), 'at least one option');
bad(() => groupData({ name: 'X', options: [{ name: 'a' }, { name: 'A' }] }), 'same name');
bad(() => groupData({ name: 'X', options: [{ name: 'a', price: -1 }] }), 'price');

// subcategories: two levels only
const cats = [{ id: 1, parentId: null }, { id: 2, parentId: 1 }, { id: 3, parentId: null }];
const prisma = { category: { findUnique: async ({ where }) => cats.find((c) => c.id === where.id) || null, count: async ({ where }) => cats.filter((c) => c.parentId === where.parentId).length } };
assert.equal(await checkParent(prisma, 0, { parentId: '' }), null);
assert.equal(await checkParent(prisma, 0, { parentId: 1 }), 1);
await assert.rejects(checkParent(prisma, 1, { parentId: 1 }), /own parent/);
await assert.rejects(checkParent(prisma, 0, { parentId: 2 }), /two levels/);
await assert.rejects(checkParent(prisma, 1, { parentId: 3 }), /has subcategories/);
await assert.rejects(checkParent(prisma, 0, { parentId: 99 }), /no longer exists/);
assert.equal(await checkParent(prisma, 3, { parentId: 1 }), 1);

console.log('phase 2 rules: ok');
