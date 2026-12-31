// SPDX-License-Identifier: MIT
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {get,search}=require('./knowledge.js');
test('returns a current section, leaving the superseded value out of the excerpt',()=>{
  const r=get(0);
  assert.equal(r.status,'review');
  assert.match(r.title,/QC-14.*B.*3.1/);
  assert.match(r.reason,/12.05/);
  assert.doesNotMatch(r.reason,/10\.00/);
  assert.equal(r.rows.length,2);
});
test('explicit obsolete or unknown revision cannot return a value',()=>{
  for(const q of ['P-20 Rev A 孔徑','P-20 A 版孔徑','P-20 版次Z 孔徑']){
    const r=search(q); assert.equal(r.status,'hold');assert.doesNotMatch(r.reason,/mm/);
  }
});
test('refuses ambiguous, unsupported and missing documents',()=>{
  for(const q of ['P-20 孔徑和厚度','P-20 P-21 孔徑','P-21 孔徑','孔徑','P-20 粗糙度','P-20 A版 B版 孔徑','',null]){
    assert.equal(search(q).status,'missing');
  }
});
test('supports the other controlled topics, without showing another part',()=>{
  assert.match(search('Ｐ２０ Ｂ版 板厚').title,/3.2/);
  assert.match(search('重複 PO').title,/SO-02/);
  assert.equal(search('P-21 重複 PO').status,'missing');
});
test('preset scenarios are current, superseded, and unanswerable',()=>{
  assert.deepEqual([0,1,2].map(i=>get(i).status),['review','hold','missing']);
});
