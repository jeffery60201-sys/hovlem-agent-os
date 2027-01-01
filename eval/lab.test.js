// SPDX-License-Identifier: MIT
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {answer} = require('../workbench/assist/retrieval.js');
const lab = require('./lab');
const {start} = require('./server');

test('six synthetic queries expose a real vocabulary miss and two valid abstentions',async()=>{
  const run=await lab.evaluate(lab.fixtures());
  assert.deepEqual(run.counts,{pass:5,miss:1});
  assert.equal(run.rows[0].citations[0].section,'L1');
  assert.equal(run.rows[1].citations[0].section,'L2');
  assert.equal(run.rows[2].citations[0].id,'RFQ');
  assert.equal(run.rows[3].mode,'abstain');
  assert.equal(run.rows[4].status,'miss');
  assert.equal(run.rows[5].mode,'abstain');
  assert.equal(run.apiCostUSD,0);
  assert.ok(run.elapsedMs>=0 && run.rows.every(row=>row.ms>=0));
  run.dataset.cases[4].q='carton inserts';
  assert.deepEqual((await lab.evaluate(run.dataset)).counts,{pass:6});
});

test('sample review is ordinary text; compact and spaced revision labels remain binding',async()=>{
  for(const rev of ['RevB','Rev B','Rev. B','Revision B','Rev12','RevA2','Rev AB']) {
    const documents=[{id:'QC',title:'LT-12 '+rev+' sample review',text:'Check LED output.'}];
    assert.equal((await answer({question:'LT-12 '+rev+' LED',documents})).mode,'extractive',rev);
    assert.equal((await answer({question:'LT-12 Rev C LED',documents})).mode,'abstain',rev);
  }
});

test('reject invalid references, invented gold text, duplicate IDs and empty sets',()=>{
  for(const edit of [
    d=>d.cases=[], d=>d.documents=[], d=>d.documents.push(d.documents[0]),
    d=>d.documents[1].title='  ',d=>d.cases[0].needle='fake answer',
    d=>d.cases[1].doc='MISSING',d=>d.cases[3].needle='fake response',
    d=>d.documents[0].id='bad',d=>d.cases[0].q='x'.repeat(501)
  ]) {
    const data=lab.fixtures(); edit(data);
    assert.throws(()=>lab.validate(data),TypeError);
  }
});

test('accept upper bounds and reject the first extra case or document',()=>{
  const d=lab.fixtures();
  while(d.documents.length<8) d.documents.push({id:'D'+d.documents.length,title:'SOP',text:'A'.repeat(4000)});
  while(d.cases.length<24) d.cases.push({q:'x'.repeat(500),doc:'',needle:''});
  assert.deepEqual(lab.validate(d),d);
  assert.throws(()=>lab.validate({...d,cases:d.cases.concat(d.cases[0])}),TypeError);
  assert.throws(()=>lab.validate({...d,documents:d.documents.concat({id:'MORE',title:'x',text:'x'})}),TypeError);
});

test('only top evidence counts; warnings, false answers and wrong excerpts remain visible',()=>{
  const expected={doc:'PACK',needle:'divider'};
  const r={mode:'extractive',warnings:[],citations:[{id:'RFQ',excerpt:'divider'},{id:'PACK',excerpt:'divider'}]};
  assert.equal(lab.score(expected,r),'wrongSource');
  assert.equal(lab.score({doc:''},r),'falseAnswer');
  assert.equal(lab.score({...expected,doc:'RFQ',needle:'cartons'},r),'wrongText');
  assert.equal(lab.score(expected,{...r,warnings:['fallback']}),'warning');
});

test('review history never rewrites machine scores or accepts unreasoned decisions',async()=>{
  const run=await lab.evaluate(lab.fixtures());
  const input={index:4,note:'Use carton inserts',decision:'reject'};
  const v2=lab.review(run,input);
  const v3=lab.review(v2,{...input,decision:'accept',note:'Checked'});
  assert.equal(run.reviews.length,0);
  assert.equal(v3.reviews.length,2);
  assert.equal(v3.rows[4].status,'miss');
  for(const edit of [{decision:'buy'},{note:' '},{index:-1},{index:6},{index:1.5}]) {
    assert.throws(()=>lab.review(run,{...input,...edit}),TypeError);
  }
});

test('alternative model costs respect per-million rates and reject invalid token counts',()=>{
  const x={input:1e6,output:500000,inputRate:2,outputRate:4};
  assert.equal(lab.estimate(x),4);
  assert.equal(lab.estimate({...x,input:0,output:0}),0);
  for (const patch of [{output:-1},{input:1.1},{input:1e9+1},{inputRate:Infinity},{outputRate:NaN}])
    assert.throws(()=>lab.estimate({...x,...patch}),TypeError);
});

async function client(t) {
  const service=await start();
  t.after(()=>service.close());
  const post=(route,input,headers={})=>fetch(service.url+'/api/'+route,{method:'POST',
    headers:{'Content-Type':'application/json','X-Hovlem':'evaluation',...headers},
    body:typeof input==='string'?input:JSON.stringify(input)});
  return {post,url:service.url};
}

test('loopback API stores an immutable report with ordered SQLite review events',async t=>{
  const {url,post}=await client(t);
  for (const path of ['/eval/local','/eval/app.js','/eval/lab.js','/eval/style.css','/workbench/assist/retrieval.js'])
    assert.equal((await fetch(url+path)).status,200,path);
  const run=await (await post('eval',{dataset:lab.fixtures()})).json();
  assert.equal(run.counts.pass,5);
  const body={id:run.id,index:4,decision:'reject',note:'check packaging'};
  assert.equal((await post('review',body)).status,200);
  assert.equal((await post('review',{...body,decision:'accept'})).status,200);
  assert.equal((await post('review',{...body,index:6})).status,400);
  const replay=await (await post('report',{id:run.id})).json();
  assert.deepEqual(replay.rows,run.rows);
  assert.deepEqual(replay.reviews.map(v=>v.decision),['reject','accept']);
});

test('API rejects invalid data, unconfigured model requests and cross-origin posts',async t=>{
  const {post}=await client(t);
  assert.equal((await post('report',{id:'missing'})).status,404);
  assert.equal((await post('eval',{dataset:lab.fixtures(),model:true})).status,400);
  assert.equal((await post('eval',{})).status,400);
  assert.equal((await post('eval','{')).status,400);
  assert.equal((await post('eval',{}, {'Content-Type':'text/plain'})).status,415);
  assert.equal((await post('eval',{},{'X-Hovlem':'other'})).status,403);
  assert.equal((await post('eval',{},{Origin:'https://example.invalid'})).status,403);
  assert.equal((await post('eval','X'.repeat(262145))).status,413);
});
