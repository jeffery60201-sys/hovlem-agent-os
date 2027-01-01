// SPDX-License-Identifier: MIT
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {createStudy, validate, restore, summarize, median, elapsed, order, active, record} = require('./timing.js');

function measured() {
  const study = createStudy('real');
  Object.assign(study.cases[0], {human: 10, ai: 15, review: 5, api: 1, corrections: 0});
  Object.assign(study.cases[1], {human: 90, ai: 20, review: 0, api: 2, corrections: 2});
  return study;
}
test('independent studies contain ten blank slots and no generated samples', () => {
  const s = createStudy();
  assert.equal(s.mode, 'trial');
  assert.equal(s.cases.length, 10);
  assert.deepEqual(order(1), ['human','ai','review']);
  assert.deepEqual(order(2), ['ai','review','human']);
  assert.equal(summarize(s).pairs, 0);
  for (const key of ['pct','manual','medianHuman','assisted','api','roi','saved','net'])
    assert.equal(summarize(s)[key], null);
  assert.equal(active(), null);
  assert.equal(record('copy'), false);
});
test('ratio uses paired totals and includes explicitly measured zero review', () => {
  const s = measured();
  Object.assign(s.cases[2], {human: 200, ai: 30});
  const a = summarize(s);
  assert.equal(a.pairs, 2);
  assert.equal(a.manual, 100);
  assert.equal(a.assisted, 40);
  assert.equal(a.ai, 35);
  assert.equal(a.review, 5);
  assert.equal(a.pct, 60);
  assert.equal(a.medianHuman, 50);
  assert.equal(a.medianAssisted, 20);
  assert.equal(a.counts.corrections, 2);
  assert.equal(a.counts.humanDate, null);
  assert.equal(a.manualCost, null);
  assert.equal(a.net, null);
  assert.equal(a.roi, null);
});
test('labor, API fees, and net savings honor missing values', () => {
  const s = measured();
  s.wage = 3600;
  const a = summarize(s);
  assert.equal(a.manualCost, 100);
  assert.equal(a.assistedLabor, 40);
  assert.equal(a.assistedCost, 43);
  assert.equal(a.net, 57);
  assert.equal(a.roi, 57 / 43 * 100);
  s.cases[0].api = null;
  assert.equal(summarize(s).net, null);
  assert.equal(summarize(s).laborSaved, 60);
  s.cases[0].api = 0;
  s.cases[1].api = 0;
  s.wage = 0;
  assert.equal(summarize(s).net, 0);
  assert.equal(summarize(s).roi, null);
});
test('slower runs are retained and missing error data never becomes zero', () => {
  const s = measured();
  s.cases[1].review = null;
  s.wage = 3600;
  const a = summarize(s);
  assert.equal(a.pct, -100);
  assert.equal(a.net, -11);
  assert.equal(a.counts.aiMajor, null);
  for (const key of Object.keys(a.counts)) s.cases[0][key] = 0;
  s.cases[0].aiMajor = 2;
  assert.equal(summarize(s).counts.aiMajor, 2);
  assert.equal(summarize(s).assessed, 1);
});
test('ten pairs, odd/even medians and increasing timer', () => {
  const s = createStudy();
  for (const c of s.cases) Object.assign(c, {human:c.id, ai:c.id, review:0});
  assert.equal(summarize(s).pairs, 10);
  assert.equal(summarize(s).medianHuman, 5.5);
  assert.equal(median([7,2,10]), 7);
  assert.equal(median([]), null);
  assert.equal(elapsed({base:3, start:500}, 3350), 5.85);
  assert.equal(elapsed({base:3, start:500}, 0), 3);
});
test('round trip preserves nulls, operation sequence and anonymized IDs', () => {
  const s = measured();
  s.cases[0].events.push({phase:'ai', kind:'generate', seconds:0.342});
  assert.deepEqual(restore(JSON.stringify(s)), s);
  assert.throws(() => restore('xyz'));
  assert.throws(() => restore(' '.repeat(2*1024*1024+1)));
});
test('malformed, duplicate, unbounded and non-numeric observations rejected', () => {
  for (const bad of [{id:2},{human:0},{ai:0},{review:-1},{human:Infinity},
    {human:'3'}, {api:-2}, {corrections:0.1},{humanDate:-1},{aiMajor:NaN},{comment:'private'},
    {events:[{phase:'ai',kind:'<x>',seconds:1}]}, {events:[{phase:'s',kind:'copy',seconds:1}]}]) {
    const s = measured();
    Object.assign(s.cases[0], bad);
    assert.throws(() => validate(s));
  }
  assert.throws(() => validate({...measured(),wage:-5}));
  assert.throws(() => validate({...measured(),mode:'unknown'}));
  assert.throws(() => validate({...measured(),cases:[]}));
  assert.throws(() => validate({...measured(),schema:'unknown'}));
});
