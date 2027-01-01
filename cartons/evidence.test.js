// SPDX-License-Identifier: MIT
// Fictional LT-12 Rev B. All monetary values are USD cents.
'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { evaluate } = require('./engine.js');

function checkDecision(qty, days, choice, totalCents) {
  const result = evaluate({ qty, days });
  assert.equal(result.choice, choice, `choice for ${qty} units by day ${days}`);
  assert.equal(result.totalCents, totalCents, `total for ${qty} units by day ${days}`);
  return result.rows;
}

test('Unconfirmed demand stays on hold even when both suppliers could arrive', () => {
  for (let days = 1; days <= 90; days++) {
    const rows = checkDecision(null, days, 'HOLD', null);
    assert.deepEqual(rows.map(row => [row.id, row.pack]), [['A', 24], ['B', 20]]);
    for (const row of rows) {
      assert.equal(row.eligible, false);
      for (const key of ['cartons', 'unitCents', 'totalCents', 'nextQty']) {
        assert.equal(row[key], null, key);
      }
      assert.deepEqual(row.reasons, ['QUANTITY']);
    }
  }
});

test('Quantity must be an integer from 1 to 5000 or explicit null', () => {
  for (const qty of [undefined, 0, -1, 5001, 600.5, NaN, Infinity, '600', '', true, [600], {}, 600n]) {
    assert.throws(() => evaluate({ qty, days: 44 }), `qty = ${String(qty)}`);
  }
  assert.throws(() => evaluate({ days: 44 }));
});

test('Deadline must be an integer from 1 to 90, including when demand is unknown', () => {
  for (const days of [undefined, null, 0, -1, 91, 41.5, NaN, Infinity, '44', false, [44], {}, 44n]) {
    for (const qty of [600, null]) {
      assert.throws(() => evaluate({ qty, days }), `days = ${String(days)}, qty = ${qty}`);
    }
  }
  for (const input of [undefined, null, {}, { qty: 600 }, '600', []]) {
    assert.throws(() => evaluate(input));
  }
});

test('Below both minimums, the next full orders are suggestions only', () => {
  for (const qty of [1, 456, 479]) {
    const rows = checkDecision(qty, 90, 'HOLD', null);
    assert.deepEqual(rows.map(row => [row.unitCents, row.nextQty]), [[null, 480], [null, 500]]);
  }
});

test('A accepts 20 cartons at its minimum and B accepts 25 at its own', () => {
  const [a] = checkDecision(480, 44, 'A', 268800);
  const [, b] = checkDecision(500, 41, 'B', 292500);
  assert.equal(a.cartons, 20);
  assert.equal(b.cartons, 25);
});

test('A split of 504 and 500 would fit 1004 units, but neither supplier can fill it alone', () => {
  const rows = checkDecision(1004, 90, 'HOLD', null);
  assert.deepEqual(rows.map(row => row.nextQty), [1008, 1020]);
  for (const row of rows) {
    assert.equal(row.cartons, null);
    assert.equal(row.totalCents, null);
  }
});

test('The next carton multiple cannot unlock a discount for the current order', () => {
  const rows = checkDecision(1199, 44, 'HOLD', null);
  assert.deepEqual(rows.map(row => [row.nextQty, row.unitCents]), [[1200, 560], [1200, 585]]);
  const [a] = checkDecision(2999, 44, 'HOLD', null);
  assert.deepEqual([a.nextQty, a.unitCents], [3000, 560]);
});

test('The cheaper supplier changes at the two all-unit price breaks', () => {
  checkDecision(1080, 44, 'A', 604800);
  checkDecision(1200, 44, 'B', 624000);
  checkDecision(2880, 44, 'B', 1497600);
  checkDecision(3000, 44, 'A', 1440000);
});

test('Both arrival dates are inclusive and late offers have no payable total', () => {
  const late = checkDecision(600, 40, 'HOLD', null);
  assert.deepEqual(late.map(row => [row.unitCents, row.nextQty, row.totalCents]),
    [[560, 600, null], [585, 600, null]]);
  checkDecision(600, 41, 'B', 351000);
  checkDecision(600, 43, 'B', 351000);
  checkDecision(600, 44, 'A', 336000);
});

test('The input limit does not truncate the next full carton suggestion', () => {
  const [a, b] = checkDecision(5000, 90, 'B', 2600000);
  assert.equal(a.nextQty, 5016);
  assert.equal(b.cartons, 250);
  checkDecision(5000, 1, 'HOLD', null);
});

// Independent reference tables. List every possible carton count, then fill
// the gap before each exact order with its next full order. Prices are indexed
// separately by requested units, including quantities between full cartons.
function reference(id, pack, firstCarton, lastCarton, prices) {
  const whole = new Set();
  const exact = new Map();
  const next = [];
  let start = 1;
  for (let count = 1; count <= lastCarton; count++) {
    const units = count * pack;
    whole.add(units);
    if (count < firstCarton) continue;
    exact.set(units, count);
    while (start <= units) next[start++] = units;
  }
  return { id, pack, whole, exact, next, prices };
}

const suppliers = [
  reference('A', 24, 20, 209, Array(5001).fill(null).fill(560, 480).fill(480, 3000)),
  reference('B', 20, 25, 250, Array(5001).fill(null).fill(585, 500).fill(520, 1200)),
];

for (const [days, onTime] of [[40, ''], [41, 'B'], [43, 'B'], [44, 'AB'], [45, 'AB']]) {
  test(`All 5000 quantities by day ${days} agree with enumerated full orders`, () => {
    for (let qty = 1; qty <= 5000; qty++) {
      const result = evaluate({ qty, days });
      const offers = [];
      assert.equal(result.rows.length, 2);
      for (const [i, supplier] of suppliers.entries()) {
        const { id, pack, whole, exact, next, prices } = supplier;
        const label = `${id}, ${qty} units, day ${days}`;
        const row = result.rows[i];
        const cartons = onTime.includes(id) ? exact.get(qty) : undefined;
        const eligible = cartons !== undefined;
        const cost = eligible ? cartons * (pack * prices[qty]) : null;
        assert.equal(row.id, id, label);
        assert.equal(row.pack, pack, label);
        assert.equal(row.eligible, eligible, label);
        assert.equal(row.cartons, cartons ?? null, label);
        assert.equal(row.unitCents, prices[qty], label);
        assert.equal(row.nextQty, next[qty], label);
        assert.equal(row.totalCents, cost, label);
        const reasons = [];
        if (!whole.has(qty)) reasons.push('CARTON');
        if (!onTime.includes(id)) reasons.push('DEADLINE');
        if (prices[qty] === null) reasons.push('MOQ');
        assert.ok(Array.isArray(row.reasons), label);
        assert.deepEqual([...row.reasons].sort(), reasons, label);
        if (eligible) offers.push({ id, cost });
      }
      const [best] = offers.sort((a, b) => a.cost - b.cost);
      assert.equal(result.choice, best?.id ?? 'HOLD', `choice at ${qty} units`);
      assert.equal(result.totalCents, best?.cost ?? null, `total at ${qty} units`);
    }
  });
}
