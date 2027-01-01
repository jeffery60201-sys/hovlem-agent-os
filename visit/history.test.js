'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const H = require('./history.js');

const date = '2026-12-27', end = '2027-01-02';
const item = { id: 'F01', category: 'quality', state: 'open', priority: 'normal', due: end };
function capture(changes = {}, board = {}) {
  return H.capture({ date, asOf: end, items: [{ ...item, ...changes }], ...board }, '廠商 A', 'V01');
}

test('capture projects only analytics fields, preserving Unicode and stripping private data', () => {
  const s = capture({ owner: 'private', notes: 'private' }, { contacts: ['private'], photo: 'private' });
  assert.deepEqual(s, {
    supplier: '廠商 A', visitId: 'V01', date, asOf: end, items: [{ ...item, closedOn: '' }]
  });
  assert.deepEqual(H.restore(H.serialize([s])), [s]);
  assert.equal(H.serialize([s]).includes('private'), false);
});

test('invalid dates, IDs, states, categories, priorities and incomplete reviewed findings fail closed', () => {
  for (const changes of [
    { id: '' }, { id: 'a\nb' }, { category: '' }, { category: 'other' }, { priority: '' },
    { priority: 'low' }, { state: 'done' }, { due: '' }, { due: '2026-12-26' },
    { due: '2027-02-29' }, { due: '2026-12-31T00:00:00Z' }, { closedOn: date },
    { state: 'closed' }, { state: 'closed', closedOn: '2026-12-26' },
    { state: 'closed', closedOn: '2027-01-03' }, { state: 'pending', priority: null }
  ]) assert.throws(() => capture(changes));
  for (const board of [
    { date: '2026-02-29' }, { asOf: '2026-12-26' }, { asOf: '01/01/2027' },
    { items: [] }, { items: null }, { items: [item, item] }, { items: [null] }, { items: Array(501) }
  ]) assert.throws(() => capture({}, board));
  assert.throws(() => H.capture(capture(), '  ', 'V01'));
  assert.throws(() => H.capture(capture(), 'Demo', 'V01\nV02'));
  assert.throws(() => H.report([], '2027-02-29'));
});

test('upsert replaces only the same supplier, visit and day without aliasing inputs', () => {
  const earlier = capture({}, { asOf: date });
  const current = capture();
  const original = [current, earlier, { ...current, supplier: 'B' }, { ...current, visitId: 'V02' }];
  const replacement = capture({ state: 'closed', closedOn: end });
  const updated = H.upsert(original, replacement);
  assert.equal(updated.length, 4);
  assert.equal(updated[0].items[0].state, 'closed');
  assert.deepEqual(updated.slice(1), original.slice(1));
  updated[0].items[0].state = 'pending';
  updated[1].items[0].state = 'pending';
  assert.equal(replacement.items[0].state, 'closed');
  assert.equal(current.items[0].state, 'open');
  assert.equal(earlier.items[0].state, 'open');
  assert.equal(H.upsert([earlier], current).length, 2);
  const changed = capture({}, { date: '2026-12-28' });
  for (const old of [earlier, current]) assert.throws(() => H.upsert([old], changed));
});

test('history uploads reject schema mismatches, extra fields, duplicates and size violations', () => {
  const s = capture();
  const data = JSON.parse(H.serialize([s]));
  for (const invalid of [
    null, [], {}, { ...data, schema: 2 }, { ...data, owner: 'x' }, { ...data, snapshots: [s, s] },
    { ...data, snapshots: [{ ...s, items: [...s.items, ...s.items] }] },
    { ...data, snapshots: [{ ...s, items: [item] }] },
    { ...data, snapshots: [{ ...s, owner: 'x' }] },
    { ...data, snapshots: [{ ...s, items: [{ ...s.items[0], notes: 'x' }] }] },
    { ...data, snapshots: [s, { ...s, date: '2026-12-28', asOf: '2027-01-03' }] }
  ]) assert.throws(() => H.restore(JSON.stringify(invalid)));
  assert.throws(() => H.restore('{'));
  assert.throws(() => H.restore(' '.repeat(2097152) + H.serialize([])), /2 MiB/);
  assert.throws(() => H.restore('漢'.repeat(700000)), /2 MiB/);
  assert.throws(() => H.serialize(Array(2001)));
  assert.throws(() => H.report([s, s], end));
});

test('latest snapshot as of end wins regardless of order and later closures do not leak backward', () => {
  const snapshots = H.demo().reverse();
  const prior = H.report(snapshots, '2027-01-01');
  assert.equal(prior.totals.visits, 1);
  assert.equal(prior.totals.open, 3);
  assert.equal(prior.totals.closedWeek, 0);
  assert.equal(prior.totals.score, 0);
  const report = H.report(snapshots, end);
  assert.equal(report.start, date);
  assert.equal(report.end, end);
  assert.deepEqual(report.totals, {
    visits: 3, pending: 1, excluded: 1, open: 2, overdue: 1, highOpen: 2,
    due: 4, done: 3, onTime: 2, score: 50, completion: 75, newVisits: 2, closedWeek: 3
  });
  const [a, b] = report.suppliers;
  assert.deepEqual([a.topCategory, a.completion, a.score], ['delivery', 67, 33]);
  assert.deepEqual([b.topCategory, b.completion, b.score], [null, 100, 100]);
  assert.equal(H.report(snapshots, '2026-12-19').suppliers.length, 0);
});

test('due today counts toward both rates, overdue begins tomorrow, and week includes both endpoints', () => {
  const today = H.report([capture()], end).totals;
  assert.deepEqual([today.due, today.overdue, today.score, today.completion, today.newVisits], [1, 0, 0, 0, 1]);
  assert.equal(H.report([capture()], '2027-01-03').totals.overdue, 1);
  const early = capture({ state: 'closed', closedOn: date, due: '2027-01-07' });
  const last = capture({ state: 'closed', closedOn: end }, { date: end });
  const totals = H.report([early, { ...last, visitId: 'V02' }], end).totals;
  assert.deepEqual([totals.closedWeek, totals.newVisits, totals.due, totals.done], [2, 2, 1, 1]);
  assert.equal(H.report([early], '2027-01-03').totals.closedWeek, 0);
  assert.equal(H.report([], '2028-03-05').start, '2028-02-28');
});

test('no due findings means null rates even when items have been excluded, are pending or closed early', () => {
  const s = capture({}, { items: [
    { ...item, state: 'pending' }, { id: 'F02', state: 'excluded' },
    { ...item, id: 'F03', state: 'closed', closedOn: end, due: '2027-01-03' }
  ] });
  const report = H.report([s], end);
  for (const r of [report.totals, ...report.suppliers]) {
    assert.deepEqual([r.pending, r.excluded, r.due, r.done, r.onTime, r.score, r.completion],
      [1, 1, 0, 0, 0, null, null]);
  }
  assert.equal(H.report([], end).totals.score, null);
});

test('weekly summaries provide bilingual period, risk identifiers, due dates and caveats', () => {
  for (const english of [false, true]) {
    const text = H.weekly(H.demo(), end, english);
    for (const value of [date, end, 'Demo A / V01 / F03', '2026-12-31', 'Demo A / V02 / F01',
      '2027-01-05', '50%', '75%', english ? 'Pending' : '待確認', english ? 'overdue' : '逾期']) {
      assert.ok(text.includes(value), value);
    }
    assert.doesNotMatch(text, /Demo B \/ V01 \/ F01|NaN|undefined/);
    assert.doesNotMatch(H.weekly([], end, english), /NaN|undefined|0%/);
  }
});
