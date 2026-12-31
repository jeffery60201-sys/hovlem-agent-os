// SPDX-License-Identifier: MIT
'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { create, run, total, issues, quote } = require('./flow.js');
const { suggest } = require('../workbench/assist/quote.js');
const { history, sampleRequest } = require('../workbench/assist/seeds.js');

const edit = (sku, qty) => ({ type: 'edit', sku, qty });
const switchTo = actor => ({ type: 'switch', actor });
const steps = (state, ...actions) => actions.reduce((s, a) => run(s, typeof a === 'string' ? { type: a } : a), state);
const pending = () => steps(create(), 'submit', switchTo('Morgan'));
const approved = () => steps(pending(), 'approve');

test('browser global runs without a module loader or shared state', () => {
  const window = {};
  vm.runInNewContext(fs.readFileSync(require.resolve('./flow.js'), 'utf8'), { window });
  const flow = window.HovlemFlow;
  const first = flow.create();
  first.rows[0].qty = '320';
  first.stock['P-21'] = 0;
  const other = flow.create();
  assert.equal(flow.total(other), 254000);
  assert.equal(other.stock['P-21'], 800);
  assert.equal(flow.issues(other).length, 0);
});

test('PO-782 matches the text fixture line for line and editing is immutable', () => {
  const state = create();
  const original = fs.readFileSync(require.resolve('../workbench/ocr/sample-po.txt'), 'utf8');
  for (const line of state.rows) {
    const fields = original.split(/\r?\n/).find(s => s.startsWith(line.sku)).split(/\s+/);
    assert.deepEqual(fields, [line.sku, line.qty, (line.unitCents / 100).toFixed(2),
      (line.unitCents * Number(line.qty) / 100).toFixed(2)]);
  }
  assert.ok(original.includes('TOTAL USD ' + (total(state) / 100).toFixed(2)));
  const changed = steps(state, edit('P-20', '320'), edit('P-21', '180'));
  assert.equal(total(changed), 254600);
  assert.equal(issues(changed).length, 3);
  assert.equal(steps(changed, 'submit').status, 'draft');
  assert.deepEqual(state, create());
  const corrected = steps(changed, edit('P-20', '300'), edit('P-21', '200'), 'submit');
  assert.equal(corrected.status, 'pending');
  assert.equal(corrected.error, '');
});

test('even an identical total cannot mask incorrect quantities on both lines', () => {
  const state = steps(create(), edit('P-20', '251'), edit('P-21', '252'));
  assert.equal(total(state), 254000);
  assert.equal(issues(state).length, 2);
  assert.ok(steps(state, 'submit').error);
});

test('partial, rounded, exponential and invalid quantities never become valid lines', () => {
  for (const qty of ['', '0', '-1', '3e2', '300.0', '300x', '0300', '1000001', '300.00001']) {
    const bad = steps(create(), edit('P-20', qty));
    assert.equal(total(bad), null);
    assert.ok(issues(bad).length);
    assert.equal(steps(bad, 'submit').status, 'draft');
    assert.equal(quote(qty, 'B').unitCents, null);
  }
});

test('only the assigned actor may edit, submit or review at each stage', () => {
  const draft = create();
  const morgan = steps(draft, switchTo('Morgan'));
  const own = steps(draft, 'submit');
  const blocked = [
    [draft, 'approve'], [draft, switchTo('other')], [draft, edit('P-99', '100')],
    [morgan, 'submit'], [morgan, edit('P-20', '299')], [morgan, 'sync'],
    [own, 'approve'], [own, 'reject'], [own, 'submit'], [own, edit('P-20', '299')],
    [pending(), 'sync'], [approved(), 'reject'], [approved(), 'approve'],
    [steps(approved(), switchTo('Jamie')), 'sync']
  ];
  for (const [state, action] of blocked) {
    const before = structuredClone(state);
    const after = steps(state, action);
    assert.ok(after.error);
    assert.deepEqual({ ...after, error: '', notice: '' }, { ...before, error: '', notice: '' });
    assert.deepEqual(state, before);
  }
});

test('a rejection reopens a draft and preserves the first review on resubmission', () => {
  const returned = steps(pending(), 'reject');
  assert.equal(returned.status, 'draft');
  assert.equal(returned.actor, 'Morgan');
  assert.match(returned.log.at(-1), /退回/);
  const done = steps(returned, switchTo('Jamie'), 'submit', switchTo('Morgan'), 'approve', 'sync');
  assert.equal(done.status, 'synced');
  assert.deepEqual(done.log.slice(0, returned.log.length), returned.log);
  assert.equal(done.log.filter(x => x.includes('送出')).length, 2);
});

test('both lines are checked before stock updates and a changed approval is blocked', () => {
  const state = approved();
  state.stock['P-21'] = 199;
  const result = steps(state, 'sync');
  assert.equal(result.status, 'approved');
  assert.match(result.error, /P-21/);
  assert.deepEqual(result.stock, { 'P-20': 1000, 'P-21': 199 });
  const altered = approved();
  altered.rows[0].unitCents = 500;
  assert.ok(steps(altered, 'sync').error);
  assert.deepEqual(steps(altered, 'sync').stock, create().stock);
});

test('a repeated sync preserves inventory and the original audit, then reset starts over', () => {
  const previous = approved();
  const synced = steps(previous, 'sync');
  assert.equal(synced.status, 'synced');
  assert.deepEqual(synced.stock, { 'P-20': 700, 'P-21': 600 });
  assert.deepEqual(previous, approved());
  const repeated = steps(synced, 'sync', 'sync');
  assert.equal(repeated.error, '');
  assert.match(repeated.notice, /不變/);
  assert.deepEqual(repeated.stock, synced.stock);
  assert.deepEqual(repeated.log, synced.log);
  assert.deepEqual(steps(repeated, 'reset'), create());
});

test('the two-tier estimate matches local workbench arithmetic across the full interval', async () => {
  const tiers = history.filter(r => ['Q-218', 'Q-219'].includes(r.id));
  for (let qty = 300; qty <= 500; qty++) {
    const sample = quote(String(qty), 'B');
    const result = await suggest({ request: { ...sampleRequest, qty }, history: tiers });
    assert.equal(sample.unitCents, Math.round(result.unitPrice * 100));
    assert.equal(sample.totalCents, Math.round(result.total * 100));
  }
  assert.equal(quote(400, 'B').totalCents, 204000);
  for (const [qty, rev] of [[299, 'B'], [501, 'B'], [300, 'A'], [500, 'A'], [400, '']]) {
    const result = quote(qty, rev);
    assert.equal(result.unitCents, null);
    assert.equal(result.totalCents, null);
    assert.match(result.message, /重新詢價/);
  }
});
