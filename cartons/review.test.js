// SPDX-License-Identifier: MIT
'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {evaluate, check, buyerNote} = require('./engine.js');
const cases = require('./cases.js');

// Explicit acceptance fixtures, in USD cents. A hold has no monetary total.
const expected = [
  [500,45,'B',292500], [504,45,'A',282240], [500,45,'B',292500],
  [3000,42,'B',1560000], [null,45,'HOLD',null], [2999,45,'HOLD',null],
  [3000,44,'A',1440000], [1200,40,'HOLD',null], [480,45,'A',268800],
  [1200,45,'B',624000], [600,45,'A',336000], [null,45,'HOLD',null]
];
test('Recorded responses agree with the labeled requests and the acceptance table', () => {
  assert.equal(cases.length, expected.length);
  for (const [i,c] of cases.entries()) {
    assert.equal(c.id, i+1);
    const result = check(c,c.ai);
    const {qty,days,choice,totalCents} = result.expected;
    assert.deepEqual([qty,days,choice,totalCents],expected[i],c.email);
    assert.deepEqual(result.mismatches,[],c.email);
    assert.equal(result.match,true);
  }
});
test('Treating a forecast as a purchase fails all three checks', () => {
  const result = check(cases[0],cases[6].ai);
  assert.equal(result.match,false);
  assert.deepEqual(result.mismatches,['qty','choice','totalCents']);
  assert.equal(result.expected.totalCents-500*480,52500);
});
test('A one-cent change fails, including a price entered on hold', () => {
  for (const {qty,days,ai} of cases) {
    const wrong = {...ai,totalCents:(ai.totalCents??0)+1};
    assert.deepEqual(check({qty,days},wrong).mismatches,['totalCents']);
  }
});
test('Missing, inherited, string and implicit null fields do not pass', () => {
  const c = cases[4];
  for (const invalid of [null,undefined,'HOLD',{},[],false,0,Object.create(c.ai),
    {choice:'HOLD'}, {...c.ai,totalCents:0}, {...c.ai,qty:'null'}])
    assert.equal(check(c,invalid).match,false);
  const first = cases[0];
  assert.equal(check(first,{...first.ai,qty:'500'}).match,false);
});
test('Approving four more units changes supplier, asking for an option does not', () => {
  assert.deepEqual(cases.slice(0,3).map(c=>evaluate(c).choice),['B','A','B']);
  assert.equal(check(cases[1],cases[0].ai).match,false);
  assert.doesNotMatch(buyerNote(cases[2]),/504/);
});
test('A faster arrival can outweigh the volume rate', () => {
  assert.deepEqual([40,42,44].map(days=>evaluate({qty:3000,days}).choice),['HOLD','B','A']);
});
test('Buyer drafts omit internal amounts and supplier details', () => {
  for (const c of cases) {
    const draft=buyerNote(c);
    assert.match(draft,/LT-12 Rev B/);
    assert.doesNotMatch(draft,/\$|USD|supplier|factory|margin|FOB|MOQ|\d+\.\d\d/i);
  }
});
test('Holds ask for confirmation without changing the release', () => {
  assert.match(buyerNote(cases[4]),/confirm the approved release quantity/);
  assert.match(buyerNote(cases[5]),/consider 3,000 units\?/);
  assert.match(buyerNote(cases[7]),/flexibility on timing/);
  assert.equal(evaluate(cases[5]).totalCents,null);
  assert.equal(cases[5].qty,2999);
});
