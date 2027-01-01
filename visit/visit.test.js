// SPDX-License-Identifier: MIT
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const V=require('./engine.js');
const M=require('./model.js');
const input={site:'LT-12',date:'2026-12-29',asOf:'2027-01-02',
  notes:'外箱條碼無法掃描｜負責：包裝組｜期限：2027-01-01｜一般'};
test('No silent rounding of dates or accepting placeholder owners',()=>{
  const b=V.create(input);
  for(const owner of ['TBD','待指派','???','-'])
    assert.throws(()=>V.confirmItem(V.edit(b,'F01',{owner}),'F01'));
  assert.throws(()=>V.at(b,'2026-12-28'));
  assert.equal(V.summary(V.at(b,'2027-01-01')).overdue,0);
  assert.equal(V.summary(b).overdue,1);
});
test('Exclusion needs a reason, stays internal and can be reversed',()=>{
  const b=V.create({...input,notes:input.notes+'\nThanks for lunch.'});
  assert.equal(b.items[1].category,'review');
  assert.throws(()=>V.exclude(b,'F02',''));
  const c=V.confirmItem(V.exclude(b,'F02','Internal lunch'),'F01');
  assert.equal(V.summary(c).excluded,1);
  assert.match(V.email(c),/barcode/);
  assert.doesNotMatch(V.email(c),/lunch|F02|包裝組/);
  assert.equal(V.email(V.reopen(c,'F02')),'');
});
test('Draft changes with dates, never includes private evidence or site code',()=>{
  const b=V.confirmItem(V.create(input),'F01');
  assert.match(V.email(b),/new date/);
  assert.doesNotMatch(V.email(b),/LT-12|外箱/);
  assert.match(V.email(V.at(b,'2027-01-01')),/respond by/);
  assert.equal(V.email(V.close(b,'F01','raw photo ID')),'');
});
test('Correction regenerates the default template but preserves a human request',()=>{
  const b=V.create(input);
  const q=V.edit(b,'F01',{category:'quality'});
  assert.notEqual(q.items[0].action,b.items[0].action);
  const h=V.edit(q,'F01',{action:'Review the serial number.'});
  assert.equal(V.edit(h,'F01',{category:'process'}).items[0].action,h.items[0].action);
  assert.throws(()=>V.edit(b,'F01',{action:'Hi\nAnother line'}));
});
test('CSV uses one quoted field per value, protects formula prefixes and escapes quotes',()=>{
  const b=V.create({...input,site:'=12+7',notes:'@test "A,B"｜負責：+23｜期限：2027-01-02｜一般'});
  const csv=V.csv(b);
  assert.ok(csv.startsWith('\uFEFF"工廠代號"'));
  assert.match(csv,/"'=12\+7"/);
  assert.ok(csv.includes('"\'@test ""A,B"""'));
  assert.ok(csv.includes('"\'+23"'));
  assert.equal(csv.trim().split('\r\n').length,2);
  assert.ok(V.csv(b,true).includes('"Observation"'));
});
test('Draft import recomputes suggestions and rejects structural changes',()=>{
  const b=V.create(input);
  const i=b.items[0];
  const forged={...i,body:'replace',state:'closed',suggestion:{category:'delivery'}};
  const restored=V.restore(JSON.stringify({...b,items:[forged]}));
  assert.equal(restored.items[0].state,'pending');
  assert.equal(restored.items[0].body,i.body);
  assert.deepEqual(restored.items[0].suggestion,i.suggestion);
  for(const patch of [{id:'F09'},{source:'line\nbreak'},{category:'unknown'},{priority:'urgent'},{state:'approved'}])
    assert.throws(()=>V.restore(JSON.stringify({...b,items:[{...i,...patch}]})));
  assert.throws(()=>V.edit(b,'F01',{state:'closed'}));
});
test('Limits and duplicate labels fail closed',()=>{
  for(const notes of ['','Owner: A | high','a'.repeat(601),Array(51).fill('a').join('\n')])
    assert.throws(()=>V.create({...input,notes}));
  assert.equal(V.create({...input,notes:input.notes+'｜重大'}).items[0].priority,'');
  assert.equal(V.create({...input,notes:Array(50).fill(input.notes).join('\n')}).items.length,50);
});
test('Evaluation sets have disjoint observations and balanced classes by language',()=>{
  const seen=new Set();
  for(const [rows,n] of [[require('./heldout.json'),3],[require('./final-set.json'),4]]){
    for(const lang of ['zh','en'])for(const category of V.categories)
      assert.equal(rows.filter(x=>x.lang===lang&&x.expected===category).length,n);
    for(const r of rows){
      assert.ok(!seen.has(r.text));
      seen.add(r.text);
      assert.ok(V.categories.includes(M.classify(r.text).category));
    }
  }
  assert.equal(seen.size,70);
});
test('Lighting template requires an actual lighting reference',()=>{
  const board=V.create({...input,notes:'Switch failed functional test'});
  assert.equal(board.items[0].category,'quality');
  assert.doesNotMatch(board.items[0].action,/lighting/);
});
