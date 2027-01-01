// SPDX-License-Identifier: MIT
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const H=require('./history.js');
const V=require('./engine.js');
const note='條碼錯誤｜負責：包裝組｜期限：2027-01-02｜重大';
const visit=()=>V.create({site:'INTERNAL',date:'2026-12-28',asOf:'2027-01-04',notes:note});
const open=()=>V.confirmItem(V.edit(visit(),'F01',{category:'packaging'}),'F01');
const capture=b=>H.capture(b,'QA','V-1');

test('Reviewed media append preserves IDs, evidence and earlier decisions',()=>{
  const closed=V.close(open(),'F01','QA-private','2027-01-01');
  const merged=V.append(closed,'LED fails to light up.\nCheck the work instructions.');
  assert.deepEqual(merged.items[0],closed.items[0]);
  assert.deepEqual(merged.items.map(x=>[x.id,x.state]),[['F01','closed'],['F02','pending'],['F03','pending']]);
  assert.equal(V.email(merged),'');
  assert.equal(closed.items.length,1);
  assert.equal(merged.items[0].closedOn,'2027-01-01');
  assert.doesNotMatch(H.serialize([capture(merged)]),/INTERNAL|QA-private|包裝組|instructions/);
});
test('Media cannot exceed batch size, append empty findings or silently truncate a long line',()=>{
  for(const text of ['   ','Owner: QA',Array(50).fill(note).join('\n'),'a'.repeat(601)])
    assert.throws(()=>V.append(open(),text));
});
test('Closures must be inside the visit and review dates, including leap rules',()=>{
  for(const date of ['2026-12-27','2027-01-05','2026-12-32','','2027-02-29'])
    assert.throws(()=>V.close(open(),'F01','doc',date));
  const closed=V.close(open(),'F01','doc');
  assert.equal(closed.items[0].closedOn,'2027-01-04');
  assert.throws(()=>V.at(closed,'2027-01-02'));
  assert.equal(V.reopen(closed,'F01').items[0].closedOn,'');
  assert.equal(V.edit(closed,'F01',{priority:'normal'}).items[0].closedOn,'');
  assert.match(V.csv(closed),/doc","2027-01-04/);
});
test('Loading a saved visit keeps a date hint but never grants closure credit',()=>{
  const restored=V.restore(JSON.stringify(V.close(open(),'F01','ref','2027-01-01')));
  assert.equal(restored.items[0].priorClosure,'2027-01-01');
  assert.equal(restored.items[0].closedOn,'');
  const t=H.report([capture(restored)],'2027-01-04').totals;
  assert.equal(t.pending,1);assert.equal(t.score,null);
});
test('Actual closure date, not the saved review date, determines performance',()=>{
  const before=V.at(open(),'2027-01-02');
  let book=H.upsert([],capture(before));
  book=H.upsert(book,capture(V.close(open(),'F01','retest','2027-01-03')));
  const early=H.report(book,'2027-01-02').totals;
  const late=H.report(book,'2027-01-04').totals;
  assert.equal(early.done,0);assert.equal(early.due,1);assert.equal(early.overdue,0);
  assert.equal(late.done,1);assert.equal(late.score,0);assert.equal(late.closedWeek,1);
  const fixed=H.upsert(book,capture(V.close(open(),'F01','corrected','2027-01-02')));
  assert.equal(H.report(fixed,'2027-01-04').totals.score,100);
  assert.equal(fixed.length,2);
});
