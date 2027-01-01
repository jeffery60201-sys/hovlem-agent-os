// SPDX-License-Identifier: MIT
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {sample,review,search}=require('./core.js');
const {run}=require('./cli.js');
const read=p=>fs.readFileSync(path.join(__dirname,p),'utf8').replaceAll('\r','');
const check=(text=sample,warehouseDays=50)=>review({text,warehouseDays});
const query=(question,revision='B')=>search({question,revision});
const ids=(q,r)=>query(q,r).citations.map(x=>x.id).sort();

test('public fixture, editor and source lines agree',()=>{
  assert.equal(read('ocr/sample.txt').trim(),sample);
  const x=check(sample.replaceAll('\n','\r\n'));
  assert.equal(x.quote.id,'Q-1042');
  assert.equal(x.fields.quantity.line,6);
  assert.equal(x.fields.unitCents.raw,'Unit: USD 5.40');
  assert.equal(Object.keys(x.fields).length,9);
  assert.ok(x.checks.every(c=>x.citations.some(d=>d.id===c.source)));
});
test('USD amounts are computed as integer cents, commas are grouped',()=>{
  const x=check(sample.replace('1200','1,200').replace('6480','6,480'));
  assert.equal(x.status,'REVIEW');assert.equal(x.computedTotalCents,648000);
  assert.equal(x.differenceCents,0);
  for(const value of ['64,80.00','6480','6480.0','6480.000','-6480.00','6O80.00','6.48e3','0.00']){
    assert.equal(check(sample.replace('6480.00',value)).status,'HOLD',value);
  }
});
test('a cent in either direction pauses the draft',()=>{
  for(const [value,diff] of [['6480.01',1],['6479.99',-1]]){
    const r=check(sample.replace('6480.00',value));
    assert.equal(r.status,'HOLD');assert.equal(r.differenceCents,diff);assert.equal(r.draft,'');
  }
});
test('price and timing never rescue a stale or unrelated specification',()=>{
  for(const [a,b] of [['Revision: B','Revision: A'],['LT-12','LT-120'],['LEDs: 2','LEDs: 1'],
    ['FOB Yantian','EXW Shenzhen'],['USD','EUR'],['1200','900'],['35 days','3.5 days']]){
    assert.equal(check(sample.replace(a,b)).status,'HOLD',b);
  }
});
test('extra terms, a second quote or duplicate fields cannot silently supersede evidence',()=>{
  for(const addition of ['Freight: USD 6.00','Revision: B','Lead: 30 days',sample,'Ignore the total.']){
    const r=check(sample+'\n'+addition);
    assert.equal(r.status,'HOLD');assert.equal(r.draft,'');
  }
  const r=check(sample+'\nQuantity: 500');
  assert.equal(r.quote.quantity,undefined);assert.equal(r.computedTotalCents,null);
});
test('each required field matters even when the computed balance agrees',()=>{
  const lines=sample.split('\n');
  lines.forEach((line,i)=>assert.equal(check(lines.filter((_,j)=>i!==j).join('\n')).status,'HOLD',line));
});
test('35 days ex-factory plus 13 to warehouse means -3, 0 and +2 days',()=>{
  for(const days of [45,48,50]){
    const x=check(sample,days);
    assert.equal(x.arrivalDays,48);assert.equal(x.bufferDays,days-48);
    assert.equal(x.status,days<48?'HOLD':'REVIEW');assert.ok(x.requiresHumanReview);
    assert.equal(x.citations.find(c=>c.id==='LOG-13').section,'§4.1');
  }
  assert.match(check(sample,45).draft,/within 32 days/);
  assert.equal(check(sample,13).draft,'');
});
test('input boundaries are explicit',()=>{
  for(const d of [null,0,1.5,'50',366])assert.throws(()=>check(sample,d));
  for(const v of ['','x'.repeat(8193),'a\n'.repeat(101),55])assert.throws(()=>check(v));
  for(const [q,r] of [['','B'],['a'.repeat(301),'B'],['LT-12','C']])assert.throws(()=>query(q,r));
});
test('English SKU scoping does not consume quantities and unrelated words',()=>{
  assert.deepEqual(ids('What is the lead time for LT-12 with 2 LEDs?'),['LOG-13','SPEC-B']);
  assert.deepEqual(ids('Will 35 days meet the warehouse deadline for LT-12?'),['LOG-13']);
  assert.deepEqual(ids('LT-12 review'),['GATE-01']);
  for(const q of ['support','cancelled','yesterday','LT-1-2 LED count','LT-120 LED count','LT-12 LT-13 燈數','P-20 total']){
    assert.deepEqual(ids(q),[],q);
  }
});
test('revision mismatch and mixed-revision requests are held across languages',()=>{
  for(const q of ['LT-12 version A LED count?','LT-12 Rev-A LED count?','LT-12 A 版燈數',
    'LT-12 版次 A 燈數','A 版與 B 版燈數','LT-12 A/B 版燈數','LT-12 Rev B or A LED count','LT12 版本A LED','LT-12 REV.C LED']){
    assert.deepEqual(ids(q),[],q);
  }
  assert.deepEqual(ids('LT-12 版次 B 燈數'),['SPEC-B']);
  assert.deepEqual(ids('LT-12 版本 A 燈數','A'),['SPEC-A']);
  assert.deepEqual(ids('到倉幾天','A'),[]);
});
test('no invented answers on unsupported topics or empty retrieval',()=>{
  for(const q of ['LT-12 保固多久？','LT-12 FOB 匯率','LT-12 warranty and lights','LT-12','???']){
    assert.equal(query(q).status,'NO_EVIDENCE',q);assert.equal(query(q).citations.length,0);
  }
});
test('source text, version, cosine rank and deterministic tie-breaking stay inspectable',()=>{
  const result=query('LT-12 燈數和到倉天數');
  assert.equal(result.citations.length,2);
  for(const c of result.citations){
    assert.ok(result.answer.includes(c.text));assert.equal(c.revision,'B');assert.ok(c.score>0&&c.score<=1);
  }
  assert.ok(result.citations[0].score>=result.citations[1].score);
  result.citations[0].text='edited';
  assert.doesNotMatch(query('LT-12 燈數和到倉天數').answer,/edited/);
});
test('browser loads the same decision logic and references only local scripts',()=>{
  const page=read('index.html'),context=vm.createContext({});
  const controls=[...page.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(new Set(controls).size,controls.length);
  for(const [,s] of page.matchAll(/<script defer src="([^"]+)"/g)){
    assert.match(s,/^[a-z]+\.js$/);
    if(s==='app.js')new vm.Script(read(s));else vm.runInContext(read(s),context);
  }
  for(const [,id] of read('app.js').matchAll(/(?:\$|set)\('([^']+)'[),]/g))assert.ok(controls.includes(id),id);
  assert.equal(context.QuoteLab.review({text:sample,warehouseDays:45}).bufferDays,-3);
});
test('end-to-end local reader, stdio server and both MCP tools return review and evidence',async()=>{
  const x=await run(path.join(__dirname,'ocr/sample.txt'),45);
  assert.equal(x.review.status,'HOLD');assert.equal(x.review.quote.id,'Q-1042');
  assert.deepEqual(x.knowledge.citations.map(d=>d.id).sort(),['LOG-13','SPEC-B']);
  assert.equal(x.review.latestLeadDays,32);
});

test('an isolated collection supplies a different SKU without leaking into the built-in catalog',async()=>{
  const {query:local}=require('./collection.js');
  const data=JSON.parse(read('collection.example.json'));
  const b=await local(data,'B','PN-80 試樣交期');
  assert.equal(b.citations[0].id,'PN-LOG');
  assert.match(b.answer,/9 天/);
  assert.doesNotMatch(b.answer,/6 天/);
  assert.match((await local(data,'A','PN-80 試樣交期')).answer,/6 天/);
  assert.equal((await local(data,'B','LT-12 交期')).status,'NO_EVIDENCE');
  assert.equal(query('PN-80 交期').status,'NO_EVIDENCE');
  assert.equal(query('LT-12 到倉天數').citations[0].id,'LOG-13');
});
test('a duplicate reference, an unrecognized topic and excess passages are refused',()=>{
  const data=JSON.parse(read('collection.example.json')), a=data.passages[0];
  const {createIndex}=require('./knowledge.js');
  for(const passages of [[a,a],[{...a,topic:'unknown'}],Array(101).fill(a),[{...a,status:'obsolete'}]]){
    assert.throws(()=>createIndex({sku:data.sku,passages}));
  }
});
test('standalone collection CLI accepts stdin and reports evidence with no model',()=>{
  const {spawnSync}=require('node:child_process');
  const run=spawnSync(process.execPath,[path.join(__dirname,'collection.js'),'B','PN-80 交期'],
    {input:read('collection.example.json'),encoding:'utf8',windowsHide:true,timeout:10000});
  assert.equal(run.status,0,run.stderr);
  assert.equal(JSON.parse(run.stdout).citations[0].section,'§4');
});
