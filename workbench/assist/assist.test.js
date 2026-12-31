// SPDX-License-Identifier: MIT
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const http=require('node:http');
const {EventEmitter}=require('node:events');
const {answer,suggest,documents,history,sampleRequest}=require('./index');

const ask=(question,opts={})=>answer({question,documents,...opts});
const quote=(patch={},opts={})=>suggest({request:{...sampleRequest,...patch},history,...opts});

function fakeOllama(t,output,{model='demo:1b',metadata,fail=false}={}){
  const prior=process.env.HOVLEM_OLLAMA_MODEL;
  process.env.HOVLEM_OLLAMA_MODEL=model;
  t.after(()=>{
    if(prior===undefined)delete process.env.HOVLEM_OLLAMA_MODEL;
    else process.env.HOVLEM_OLLAMA_MODEL=prior;
  });
  const calls=[];
  t.mock.method(http,'request',(opts,cb)=>{
    assert.equal(opts.hostname,'127.0.0.1');
    assert.equal(opts.port,11434);
    assert.equal(opts.method,'POST');
    assert.ok(opts.signal instanceof AbortSignal);
    const request=new EventEmitter();
    request.end=body=>{
      const payload=JSON.parse(body);
      calls.push({path:opts.path,payload});
      if(fail){request.emit('error',new Error('mock network'));return;}
      const response=new EventEmitter();
      response.statusCode=200;
      response.destroy=()=>{};
      cb(response);
      const result=opts.path==='/api/show'?
        metadata||{details:{format:'gguf'},model_info:{demo:1}}:
        {done:true,message:{content:JSON.stringify(output)}};
      response.emit('data',Buffer.from(JSON.stringify(result)));
      response.emit('end');
    };
    return request;
  });
  return calls;
}

test('local retrieval cites the exact clause without calling a model',async t=>{
  const calls=fakeOllama(t,{order:['S1']});
  const r=await ask('P-20 B 版孔徑的允收範圍？');
  assert.equal(r.mode,'extractive');
  assert.equal(r.citations.length,1);
  assert.equal(r.citations[0].id,'QC-14');
  assert.equal(r.citations[0].section,'L1');
  assert.equal(r.citations[0].excerpt,documents[0].text.split('\n')[0]);
  assert.match(r.answer,/11\.95.+12\.05/);
  assert.equal((await ask('P-20 Rev B thickness')).citations[0].section,'L2');
  assert.equal((await ask('重複 PO 如何處理？')).citations[0].id,'SO-02');
  assert.equal(calls.length,0);
});

test('English query ranks the more relevant original passage first',async()=>{
  const r=await ask('How do we handle damaged cartons?');
  assert.equal(r.citations[0].id,'WI-03');
  assert.match(r.answer,/Quarantine damaged/);
  assert.equal((await ask('What is the P-20 Rev B diameter tolerance?')).citations[0].id,'QC-14');
});

test('unrelated, wrong revision, missing records or retired records never become evidence',async t=>{
  const calls=fakeOllama(t,{order:['S1']});
  for(const q of ['','P-20 A 版孔徑','P-21 B 版孔徑','P-20 B 版表面粗糙度','今天的天氣？','P-20 B 版材質','P-20 孔徑和鍍層']){
    const r=await ask(q,{useOllama:true});
    assert.equal(r.mode,'abstain',q);
    assert.deepEqual(r.citations,[]);
  }
  for(const docs of [[],undefined,[{...documents[0],current:false}],[{...documents[0],archived:true}]]){
    assert.equal((await ask('孔徑',{documents:docs})).mode,'abstain');
  }
  assert.equal(calls.length,0);
});

test('a query uses only the given corpus and keeps a literal reference into long lines',async()=>{
  const text='Log book\n'+'x '.repeat(350)+'Quarantine damaged cartons with red tabs.';
  const r=await ask('damaged cartons',{documents:[{id:77,title:'WI-08',text}]});
  assert.match(r.citations[0].section,/L2 · /);
  assert.ok(text.includes(r.citations[0].excerpt));
  assert.equal(r.citations[0].id,77);
  assert.doesNotMatch(r.answer,/supervisor/);
});

test('an unqualified SKU with conflicting revisions requires clarification',async()=>{
  const docs=[...documents,{id:301,title:'P-20 Rev A',text:'A 版孔徑為 10 mm。'}];
  assert.equal((await ask('P-20 孔徑',{documents:docs})).mode,'abstain');
  assert.match((await ask('P-20 Rev B 孔徑',{documents:docs})).answer,/12\.05/);
});

test('same revision and quantity use a median, exposing only selected fields',async()=>{
  const r=await quote({}, {history:[...history,{...sampleRequest,id:'Q-001',price:5.40,secret:'private'}]});
  assert.equal(r.status,'review');
  assert.equal(r.mode,'rules');
  assert.equal(r.unitPrice,5.30);
  assert.equal(r.total,1590);
  assert.deepEqual(r.basis,['Q-218','Q-001']);
  assert.doesNotMatch(JSON.stringify(r),/private|Q-220/);
  assert.ok(r.matches.find(x=>x.id==='Q-184').differences.some(x=>x.includes('版次')));
});

test('interpolate only between matching quantity tiers and round at the unit level',async()=>{
  const r=await quote({qty:'400'});
  assert.equal(r.unitPrice,5.10);
  assert.equal(r.total,2040);
  assert.deepEqual(r.basis,['Q-218','Q-219']);
  assert.equal((await quote({qty:300})).total,1560);
  assert.equal((await quote({qty:101})).unitPrice,5.70);
});

test('never extrapolate or reuse an obsolete spec, quote or currency',async()=>{
  for(const input of [{qty:99},{qty:501},{revision:'X'},{material:'steel'},{hole:12.1},{tolerance:0.06},{sku:'NEW'}]){
    const r=await quote(input);
    assert.equal(r.status,'requote');
    assert.equal(r.unitPrice,null);
    assert.equal(r.total,null);
  }
  for(const rows of [[{...history[1],currency:'EUR'}],[{...history[1],approved:false}],[history[1],history[1]]]){
    assert.equal((await quote({},{history:rows})).status,'requote');
  }
});

test('invalid or missing dimensions, quantity or material block pricing',async()=>{
  for(const patch of [{sku:''},{qty:'1e3'},{qty:2.1},{material:'TBD'},{tolerance:0},{hole:null},{revision:' '},{currency:'EUR'}]){
    const r=await quote(patch);
    assert.equal(r.status,'missing');
    assert.equal(r.unitPrice,null);
  }
});

test('local chat plans select only existing evidence, not secret source metadata',async t=>{
  const calls=fakeOllama(t,{order:['S1']});
  const r=await ask('P-20 孔徑',{useOllama:true,documents:[{...documents[0],private:'secret-note'}]});
  assert.equal(r.mode,'ollama');
  assert.equal(r.answer,'[1] '+r.citations[0].excerpt);
  assert.deepEqual(calls.map(x=>x.path),['/api/show','/api/chat']);
  assert.deepEqual(calls[0].payload,{model:'demo:1b'});
  assert.equal(calls[1].payload.stream,false);
  assert.doesNotMatch(JSON.stringify(calls),/secret-note|厚度/);
});

test('unsupported sources or extra output fields cannot invent text or update prices',async t=>{
  fakeOllama(t,{order:['S88'],answer:'fake-override',price:1});
  const r=await ask('孔徑',{useOllama:true});
  const s=await quote({},{useOllama:true});
  assert.equal(r.mode,'extractive');
  assert.equal(s.mode,'rules');
  assert.equal(s.unitPrice,5.20);
  assert.doesNotMatch(JSON.stringify([r,s]),/fake-override/);
});

test('model can prioritize supplier questions but cannot see or determine prices',async t=>{
  const calls=fakeOllama(t,{order:['tier','terms']});
  const r=await quote({qty:400},{useOllama:true});
  assert.equal(r.mode,'ollama');
  assert.equal(r.total,2040);
  assert.match(r.answer,/價格級距/);
  assert.doesNotMatch(JSON.stringify(calls),/Q-218|5\.20|2040/);
});

test('a remote alias is rejected before any context is sent',async t=>{
  const calls=fakeOllama(t,{order:['S1']},{metadata:{remote_host:'example.invalid',model_info:{x:1},details:{format:'gguf'}}});
  const r=await ask('孔徑',{useOllama:true});
  assert.equal(r.mode,'extractive');
  assert.equal(calls.length,1);
  assert.equal(calls[0].path,'/api/show');
});

test('cloud tags never trigger a request',async t=>{
  const calls=fakeOllama(t,{order:['S1']},{model:'example:cloud'});
  assert.equal((await ask('孔徑',{useOllama:true})).mode,'extractive');
  assert.equal(calls.length,0);
});

test('failure to connect falls back to grounded answers without leaking errors',async t=>{
  fakeOllama(t,null,{fail:true});
  const r=await ask('孔徑',{useOllama:true});
  assert.equal(r.mode,'extractive');
  assert.ok(r.warnings.length);
  assert.doesNotMatch(JSON.stringify(r),/mock network/);
});
