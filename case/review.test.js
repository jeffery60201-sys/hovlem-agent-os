// SPDX-License-Identifier: MIT
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const engine = require('../engine.js');
const sample = require('../example.json');
const { start, step, note } = require('./review.js');
const review = s => step(s, { type:'review' });
const change = (s,value) => step(s, { type:'phase', value });
const days = (s,value) => step(s, { type:'deadline', value });

test('A reproduces the public example across short, normal and extended deadlines', () => {
  for (const deadline of [33,34,37,45,49,50]) {
    const expected = engine.analyze({ ...sample, deadline });
    const result = start('original', deadline);
    assert.equal(result.best?.id ?? null, expected.bestId);
    assert.deepEqual(result.rows.map(x=>x.total),expected.rows.map(x=>x.total));
  }
  assert.equal(start().best.total,6420);
  assert.equal(start().rows[1].extra,300);
  assert.equal(start().rows[1].total,7375);
  assert.equal(days(start(),50).best.total,5920);
});

test('Revision B with only A offers keeps history but cannot be signed off', () => {
  const s = change(review(start()),'change');
  assert.equal(s.reviewed,false);
  assert.equal(s.decision,'requote');
  assert.equal(s.best,null);
  assert.equal(s.rows.length,3);
  assert.ok(s.rows.every(x => !x.eligible));
  assert.equal(days(s,50).best,null);
  assert.throws(()=>review(s),/No comparable/);
  assert.match(note(s),/second LED/);
});

test('new B offers account for actual units and require a fresh review', () => {
  const s = change(change(review(start()),'change'),'updated');
  assert.equal(s.reviewed,false);
  assert.deepEqual(s.rows.map(x => x.total),[6660,7675,6160]);
  assert.equal(s.best.id,'q1');
  assert.equal(review(s).reviewed,true);
  assert.equal(days(review(s),50).reviewed,false);
  assert.equal(days(s,50).best.id,'q3');
  assert.equal(days(s,34).best.id,'q2');
  assert.match(note(days(s,34)),/1,500/);
});

test('no fallback winner when every delivery is late', () => {
  for(const phase of ['original','updated']) {
    const s=start(phase,33);
    assert.equal(s.best,null);
    assert.equal(s.decision,'reschedule');
    assert.throws(()=>review(s),/No comparable/);
    assert.match(note(s),/33-day/);
  }
});

test('a single current quote stays separate from two stale offers, even at 50 days', () => {
  const s = start('partial',50);
  assert.equal(s.best.id,'q1');
  assert.equal(s.best.total,6660);
  assert.equal(s.count,1);
  assert.deepEqual(s.rows.map(r=>r.eligible),[true,false,false]);
  assert.match(note(s),/50 days/);
  const next = change(review(s),'updated');
  assert.equal(next.best.id,'q3');
  assert.equal(next.reviewed,false);
  assert.equal(next.cleared,true);
});

test('a fast but obsolete offer cannot rescue a late revised quote', () => {
  const s = start('partial',34);
  assert.equal(s.best,null);
  assert.equal(s.decision,'reschedule');
  assert.equal(s.rows[1].days,34);
  assert.equal(s.rows[1].current,false);
  assert.throws(()=>review(s),/No comparable/);
  assert.match(note(s),/34 days/);
  assert.match(note(s),/sample lead time/);
});

test('supplier questions omit internal comparison data in every scenario', () => {
  for (const phase of ['original','change','partial','updated']) {
    for (const deadline of [33,45,50]) {
      const s = start(phase,deadline);
      const text = note(s);
      for (const r of s.rows) {
        assert.equal(text.includes(r.name),false);
        assert.equal(text.includes(String(r.total)),false);
        assert.equal(text.includes(r.price.toFixed(2)),false);
      }
    }
  }
});

test('reset clears confirmation and rejects invalid scenario inputs', () => {
  assert.deepEqual(step(review(start('updated',50)),{type:'reset'}),start());
  assert.throws(()=>start('unknown'),/Unknown phase/);
  assert.throws(()=>start('updated',-1),/Deadline/);
  assert.throws(()=>step(start(),{type:'send'}),/Unknown action/);
});
