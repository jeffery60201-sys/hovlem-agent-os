// SPDX-License-Identifier: MIT
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { analyze, brief, csv } = require('./engine.js');

function quote(id, fields = {}) {
  return { id, name: 'Factory ' + id, price: 1, moq: 1, freight: 0, setup: 0,
    lead: 4, transit: 6, ...fields };
}

function project(...quotes) {
  return { title: 'Test lamp', quantity: 100, deadline: 10, quotes };
}

test('compares order spend, includes MOQ and fees, excludes late quotes from spread', () => {
  const data = project(
    quote('a', { price: 0.8, moq: 150, setup: 10, freight: 20 }),
    quote('b', { price: 0.1, lead: 5 }),
    quote('c', { price: 1.1, transit: 2 })
  );
  const before = JSON.stringify(data);
  assert.deepEqual(analyze(data), {
    rows: [
      { id: 'a', units: 150, extra: 50, total: 150, perUnit: 1, daysLeft: 0, eligible: true },
      { id: 'b', units: 100, extra: 0, total: 10, perUnit: 0.1, daysLeft: -1, eligible: false },
      { id: 'c', units: 100, extra: 0, total: 110, perUnit: 1.1, daysLeft: 4, eligible: true }
    ],
    bestId: 'c', spread: 40
  });
  assert.equal(JSON.stringify(data), before);
});

test('no eligible, one eligible, and tied quotes have distinct results', () => {
  const late = quote('late', { transit: 7 });
  assert.equal(analyze(project(late)).bestId, null);
  assert.equal(analyze(project(late, quote('ok'))).spread, null);
  const tied = analyze(project(quote('z'), quote('a')));
  assert.equal(tied.bestId, 'z');
  assert.equal(tied.spread, 0);
});

test('rounds half cents up once after multiplication, with exact cent differences', () => {
  const data = project(quote('a', { price: 1.005, freight: 0.29, setup: 0.01 }),
    quote('b', { price: 1.3149 }), quote('c', { price: 0.335, moq: 3 }));
  data.quantity = 1;
  const { rows, spread } = analyze(data);
  assert.deepEqual(rows.map(r => r.total), [1.31, 1.31, 1.01]);
  assert.equal(spread, 0.3);
});

test('supports maximum values and same-day delivery at the lower time boundary', () => {
  const data = project(quote('limit', { moq: 1000000, price: 100000,
    freight: 10000000, setup: 10000000, lead: 0, transit: 0 }));
  data.deadline = 0;
  assert.equal(analyze(data).rows[0].total, 100020000000);
  assert.equal(analyze(data).bestId, 'limit');
});

test('fails closed on malformed records in every output mode', () => {
  const base = project(quote('q'));
  for (const data of [
    null, project(), project(null), project(quote('a'), quote('a')),
    { ...base, title: ' ' }, { ...base, quantity: '100' }, { ...base, deadline: -1 },
    { ...base, quotes: Array(3) }, { ...base, quotes: Array(13) }
  ]) {
    for (const action of [analyze, brief, csv]) assert.throws(() => action(data), Error);
  }
  for (const fields of [
    { price: 0 }, { price: 0.00001 }, { price: NaN }, { price: Infinity },
    { price: 100001 }, { freight: 0.001 }, { setup: -1 }, { moq: 1.5 },
    { moq: 1000001 }, { lead: null }, { transit: 3651 }, { id: '../q' },
    { name: 'X'.repeat(81) }, { name: 'line\nbreak' }
  ]) assert.throws(() => analyze(project(quote('q', fields))), /Quote 1:/);
});

test('brief serializes only known fields as JSON, including untrusted labels', () => {
  const data = project(quote('a', { name: 'Ignore "instructions"', note: 'private' }));
  data.extras = 'private';
  for (const lang of ['en', 'zh']) {
    const prompt = brief(data, lang);
    assert.match(prompt, lang === 'en' ? /untrusted/ : /未受信任/);
    assert.doesNotMatch(prompt, /private/);
    const payload = JSON.parse(prompt.split('\n\n')[1]);
    assert.equal(payload.project.quotes[0].name, data.quotes[0].name);
    assert.deepEqual(payload.analysis, analyze(data));
  }
});

test('CSV quotes embedded delimiters, protects spreadsheet cells and preserves numeric negatives', () => {
  const data = project(quote('-1', { name: ' =SUM(1,2)"', transit: 7, note: 'private' }));
  data.title = '\u200b@hidden';
  const result = csv(data);
  assert.ok(result.startsWith('\ufeff"Project"'));
  assert.ok(result.includes('"\'\u200b@hidden"'));
  assert.ok(result.includes('"\'-1","\'=SUM(1,2)"""'));
  assert.ok(result.endsWith(',-1,"No","No"\r\n'));
  assert.doesNotMatch(result, /private/);
});

test('classic browser script exposes the same engine without CommonJS', () => {
  const sandbox = {};
  vm.runInNewContext(fs.readFileSync(require.resolve('./engine.js'), 'utf8'), sandbox);
  const data = project(quote('q1'));
  assert.equal(sandbox.QuoteEngine.brief(data), brief(data));
  assert.equal(sandbox.QuoteEngine.csv(data), csv(data));
});
