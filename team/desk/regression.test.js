// SPDX-License-Identifier: MIT
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const desk=require('./core.js');
const {create}=require('../engine.js');

test('reserve report R1 for the first observed sample, then prohibit reuse even after a price edit',async()=>{
  const flow=create();
  const price=await flow.advance();
  flow.approve('pricing',price.version);
  flow.patch({major:3,inspection:1});
  const initial=await flow.advance();
  assert.equal(initial.status,'HOLD');
  assert.equal(initial.input.inspection,1);
  flow.patch({sellCents:900});
  assert.throws(()=>flow.patch({major:0,inspection:1}), /new inspection/);
  assert.equal(flow.patch({major:0,inspection:2}).input.inspection,2);
});

test('mixed revisions and empty document suffixes do not pass desk checks',()=>{
  assert.deepEqual(desk.lookup('LT-12 A/B inspection'),[]);
  assert.ok(desk.lookup('price review').some(r=>r.id==='PRICE-01'));
  const sample=desk.sample();
  sample[1].id='PI-';
  assert.throws(()=>desk.assess(sample));
});
