// SPDX-License-Identifier: MIT
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const M=require('./model');
const flow='market evidence brief keywords concept spec rfq cost selection change review order qc ship margin'.split(' ');
const allB={ver0:'B',ver1:'B',ver2:'B'};
const sample=(patch={})=>({...M.initial().data,...allB,...patch});
const run=(patch={})=>M.result(M.validate(sample(patch)));
const check=(id,patch={})=>M.check(id,M.validate(sample(patch)));
function through(last='margin') {
  const state=M.initial();
  for(const id of flow) {
    if(id==='review') M.edit(state,id,allB);
    M.approve(state,id);
    if(id===last) break;
  }
  return state;
}

test('15 sequential decisions and two independent tools export their own inputs and outputs',()=>{
  const s=M.initial();
  assert.deepEqual(M.stages.map(t=>t.id),[...flow,'sales','roi']);
  for(const id of [...flow,'sales','roi']) {
    if(id==='review') M.edit(s,id,allB);
    const fields=M.stages.find(t=>t.id===id).fields;
    const before=M.report(s,id);
    assert.equal(before.confirmed,false,id);
    assert.deepEqual(before.issues,[],id);
    assert.deepEqual(Object.keys(before.inputs),fields.map(f=>f.key),id);
    M.approve(s,id); M.approve(s,id);
    const saved=JSON.parse(JSON.stringify(M.report(s,id)));
    assert.equal(saved.confirmed,true,id);
    assert.equal(saved.simulation,true,id);
    assert.ok(saved.output,id);
    assert.equal(s.log.filter(e=>e.action==='confirm' && e.id===id).length,1,id);
  }
  assert.deepEqual(s.log.map(e=>e.seq),s.log.map((_,i)=>i+1));
  assert.ok(s.log.every(e=>Number.isFinite(Date.parse(e.at))));
  const recheck=require('./recheck');
  const saved={version:1,simulation:true,...s};
  assert.equal(recheck(saved).projectedGrossUSD,3350);
  assert.equal(recheck(saved).approved,false);
  assert.throws(()=>recheck({...saved,simulation:false}));
  // An old approval in an exported file must never bypass the stock gate.
  const tampered=recheck({...saved,data:{...s.data,received:1199}});
  assert.equal(tampered.projectedGrossUSD,null);
  assert.ok(tampered.holds.some(h=>h.step==='qc'));
});

test('no skipped approvals, fabricated stage IDs, out-of-stage mutations or duplicate events',()=>{
  const s=M.initial();
  for(const id of flow.slice(1)) assert.throws(()=>M.approve(s,id),/前置/,id);
  assert.throws(()=>M.approve(s,'bad'));
  assert.throws(()=>M.edit(s,'bad',{}));
  M.edit(s,'brief',{qty:'1200',ver0:'B',po:'UNAUTHORIZED',done:['order']});
  assert.deepEqual(s,M.initial());
  M.edit(s,'brief',{qty:'1300'});
  assert.deepEqual(s.log[0].details.qty,[1200,1300]);
  const before=structuredClone(s);
  assert.throws(()=>M.edit(s,'brief',{qty:5,target:'oops'}));
  assert.deepEqual(s,before);
});

// Check each stage independently, including every user-editable field.
for (const stage of M.stages) test(stage.id+' · input boundaries and atomic rejection',()=>{
  const s=M.initial();
  for (const f of stage.fields) {
    const invalid=[null,{},false,'  ',undefined];
    const valid=[];
    if(f.kind==='number') {
      valid.push(f.min,String(f.max));
      invalid.push(f.max+1,f.min-1,'1e2','1,200',NaN,Infinity,'0.'+'1'.repeat(f.precision+1));
    } else if(f.options) {
      valid.push(...f.options);invalid.push('MISSING');
    } else if(f.kind==='date'){
      valid.push('2028-02-29');
      invalid.push('2027-02-29','2027-13-01','2027-01-32','01/02/2027');
    } else if(f.kind==='url'){
      valid.push('https://example.org/item?q=gift');
      invalid.push('https://name:pw@example.org','http://example.org','javascript:alert(1)','https://localhost');
      invalid.push('https://127.0.0.1/a','https://example.org/a b','https://intranet.localhost/');
    } else {
      const limit=f.kind==='area'?2000:80;
      valid.push('Q'.repeat(limit));
      invalid.push('Q'.repeat(limit+1),'Q\u202eA','Q\u0000A');
    }
    for(const x of valid) {
      const v=M.validate({...s.data,[f.key]:x});
      assert.equal(v[f.key],f.kind==='number'?Number(x):x,f.key);
    }
    for(const x of invalid) assert.throws(()=>M.edit(s,stage.id,{[f.key]:x}),undefined,f.key);
  }
  assert.deepEqual(s,M.initial());
});

test('market and evidence keep the buyer gap separate from retail observations',()=>{
  const r=run().market;
  assert.deepEqual(r.prices,[69.99,79.99,39.50]);
  assert.deepEqual(r.untested,['fluted glass']);
  assert.deepEqual(r.hits.find(h=>h.key==='glass'),{key:'glass',count:3,requested:true});
  assert.ok(check('evidence',{source1:sample().source0}).length);
  assert.equal(run({guide:'Glass',keywords:'GLASS，glass\n LED , '}).market.hits.length,2);
  assert.ok(check('keywords',{keywords:'LED, led,LED'}).length);
  assert.deepEqual(check('keywords',{keywords:'LED,brass'}),[]);
});

test('market text is trimmed, multiline guides survive, extra object properties are discarded',()=>{
  const clean=M.validate(sample({scope:'  US  ',guide:'Warm\nlight',extra:'Secret'}));
  assert.equal(clean.scope,'US');
  assert.equal(clean.guide,'Warm\nlight');
  assert.equal(Object.hasOwn(clean,'extra'),false);
  const state=through('brief');
  state.data.privateNotes='INTERNAL_ONLY';
  assert.doesNotMatch(JSON.stringify(M.report(state,'brief')),/INTERNAL_ONLY/);
});

test('a concept edit reopens downstream decisions and sales, leaving independent ROI intact',()=>{
  const s=through();
  M.approve(s,'sales'); M.approve(s,'roi');
  M.edit(s,'concept',{product:'Harbor II'});
  assert.deepEqual(s.done,['market','evidence','brief','keywords','roi']);
  assert.equal(M.report(s,'order').confirmed,false);
  assert.match(M.result(s.data).rfq,/Harbor II/);
  assert.match(M.result(s.data).sales.draft,/Harbor II/);
});

test('sample dates cross month, leap day and year boundaries; calculated overflows are atomic',()=>{
  const base=run();
  assert.deepEqual([base.first,base.sampleB],['2027-01-17','2027-01-24']);
  const leap=run({start:'2028-02-28',sampleDays:1,revDays:1});
  assert.deepEqual([leap.first,leap.sampleB],['2028-02-29','2028-03-01']);
  assert.equal(run({start:'2027-12-31',sampleDays:1}).first,'2028-01-01');
  for(const [id,key] of [['spec','start'],['order','issued']]){
    const state=M.initial();
    assert.throws(()=>M.edit(state,id,{[key]:'9999-12-31'}));
    assert.deepEqual(state,M.initial());
  }
});

test('RFQ carries both revisions and quantities without supplier pricing',()=>{
  const r=run();
  assert.match(r.rfq,/1,200/); assert.match(r.rfq,/Rev A/); assert.match(r.rfq,/Rev B/);
  assert.doesNotMatch(r.rfq,/Cedar|Moss|Pine|4\.55/);
  assert.ok(check('rfq',{vendor1:'cedar works'}).length);
  assert.deepEqual(r.a.rows.map(x=>x.total),[6420,7375,5920]);
  assert.equal(r.a.best.name,'Cedar Works');
  assert.equal(r.a.rows[1].extra,300);
  assert.equal(r.a.rows[2].daysLeft,-5);
  assert.ok(check('cost',{deadline:33}).length);
  assert.equal(run({deadline:34}).a.best.name,'Pine Studio');
});

test('landed terms exclude bundled charges and allocate MOQ extras over requested quantity',()=>{
  const [exw,fob,cif]=['EXW','FOB','CIF'].map(term=>run({term}).a.rows[0]);
  assert.equal(exw.landed,7450);
  assert.equal(fob.landed,7350);
  assert.equal(cif.landed,6780);
  assert.deepEqual([cif.freight,cif.insurance,cif.origin],[0,0,0]);
  assert.equal(fob.twd,235200);
  assert.equal(run({rate:0}).a.best.duty,0);
  const pine=run().a.rows[1];
  assert.deepEqual([pine.packing,pine.duty,pine.each],[525,375,8485/1200]);
  assert.equal(run({fx:31}).a.best.twd,7350*31);
});

test('duty rounds the full batch half up at a 14.5-cent boundary',()=>{
  assert.equal(run({qty:1,moq0:1,basis:2.90,rate:5}).a.rows[0].duty,.15);
  assert.equal(run({qty:1,moq0:1,basis:2.89,rate:5}).a.rows[0].duty,.14);
});

test('the buyer and sample approvals are separate gates before revised quotes',()=>{
  for (const choice of ['暫緩','未選中']) assert.ok(check('selection',{choice}).length);
  for (const approvedSample of ['待確認','退修']) assert.ok(check('change',{approvedSample}).length);
  const s=through('selection');
  M.edit(s,'change',{approvedSample:'退修'});
  assert.throws(()=>M.approve(s,'change'));
  assert.throws(()=>M.approve(s,'review'));
  assert.equal(s.done.at(-1),'selection');
});

test('original prices never win the revised bid; remaining time and budget are enforced',()=>{
  const s=through('change');
  assert.throws(()=>M.approve(s,'review'));
  assert.equal(M.result(s.data).b.best,null);
  M.edit(s,'review',{ver0:'B'});
  const partial=M.result(s.data).b;
  assert.equal(partial.best.total,6660);
  assert.equal(partial.rows[2].total,5920);
  assert.equal(partial.rows[2].eligible,false);
  M.edit(s,'review',allB);
  M.approve(s,'review');
  assert.equal(M.result(s.data).b.best.total,6160);
  assert.equal(M.result(s.data).b.best.name,'Moss Supply');
  assert.equal(run({daysB:49}).b.best.name,'Cedar Works');
  assert.equal(run({daysB:33}).b.best,null);
  assert.ok(check('review',{daysB:33}).length);
  assert.ok(check('review',{target:5.90}).length);
  assert.deepEqual(check('review',{target:5.91}),[]);
});

test('changing a specification or cost basis invalidates all quote acknowledgements',()=>{
  for(const [id,values] of [['spec',{height:306}],['cost',{rate:6}],['brief',{qty:1250}],['change',{led:3}]]){
    const s=through();
    M.edit(s,id,values);
    assert.deepEqual(s.done,flow.slice(0,flow.indexOf(id)));
    assert.deepEqual([s.data.ver0,s.data.ver1,s.data.ver2],['A','A','A']);
    if(id!=='change') assert.equal(s.data.approvedSample,'待確認');
    assert.equal(M.result(s.data).b.best,null);
    assert.throws(()=>M.approve(s,'order'));
    assert.ok(M.report(s,'margin').issues.length);
  }
});

test('PO must match winner MOQ and cannot predate the revised sample',()=>{
  const patch={daysB:34};
  assert.ok(check('order',patch).length);
  assert.deepEqual(check('order',{...patch,poQty:1500}),[]);
  assert.ok(check('order',{issued:'2027-01-23'}).length);
  assert.deepEqual(check('order',{issued:'2027-01-24'}),[]);
  const s=through('order');
  const confirmation=s.log.at(-1).details;
  assert.equal(confirmation.supplier,'Moss Supply');
  assert.equal(confirmation.units,1200);
  assert.equal(confirmation.landed,7090);
  M.edit(s,'review',{reprice2:7});
  assert.equal(s.done.at(-1),'change');
  assert.equal(M.result(s.data).b.best.name,'Cedar Works');
  assert.equal(s.log.find(e=>e.id==='order').details.supplier,'Moss Supply');
});

test('QC isolates defects and reservations before releasing stock',()=>{
  for (const p of [{received:1201},{received:1199},{sampleN:1201},{defects:81},{allowed:81},
    {defects:1,allowed:0},{reserved:1},{defects:1,allowed:1}]){
    assert.ok(check('qc',p).length,JSON.stringify(p));
  }
  const ok={poQty:1500,received:1500,daysB:34,defects:2,allowed:2,reserved:298};
  assert.deepEqual(check('qc',ok),[]);
  assert.equal(run(ok).available,1200);
  assert.equal(run(ok).balance,0);
  assert.ok(check('qc',{...ok,reserved:299}).length);
});

test('the shipment requires full stock, plausible timing, delay consent and receipt',()=>{
  const r=run();
  assert.deepEqual([r.earliest,r.due,r.late],['2027-03-23','2027-03-23',false]);
  assert.equal(run({delivered:'待出貨'}).balance,1200);
  assert.equal(run({delivered:'在途'}).balance,0);
  for(const p of [{shipQty:1199},{shipQty:1201},{reserved:1},{delivered:'在途'},
    {delivered:'待出貨'},{eta:'2027-03-22'},{eta:'2027-03-24'}]) assert.ok(check('ship',p).length);
  assert.deepEqual(check('ship',{eta:'2027-03-24',delay:'模擬買方同意延期'}),[]);
});

test('margin reflects batch spend, sales reserve, freight stress and independent FX stress',()=>{
  const r=run();
  assert.equal(r.revenue,10500);
  assert.deepEqual(r.margin.map(x=>x.profit),[3350,3299,3401]);
  assert.deepEqual(r.margin.map(x=>x.landedTWD),[226880,249568,204192]);
  assert.equal(r.margin[0].pct,100*3350/10500);
  assert.ok(run({sell:.01}).margin[0].profit<0);
  assert.deepEqual(run({term:'CIF'}).margin.map(x=>x.cost),[6610,6610,6610]);
  assert.equal(run({stress:100}).margin[2].landedTWD,0);
  assert.deepEqual(run({daysB:33}).margin,[]);
});

test('sales qualification, agency authority, pipeline backup and private draft boundaries',()=>{
  const pipeline=require('../pipeline');
  const s=run({type:'Agent',research:'INTERNAL_ONLY',fit3:'待查'}).sales;
  assert.equal(s.deal.stage,'contacted');
  assert.deepEqual([s.score,s.qualified],[3,false]);
  assert.equal(run({fit3:'符合'}).sales.qualified,true);
  assert.equal(run({fit0:'不符',fit1:'不符',fit2:'不符'}).sales.score,0);
  assert.deepEqual(pipeline.restore(s.backup),[s.deal]);
  assert.equal(s.deal.amount,null);
  assert.match(s.draft,/Subject:/);
  assert.doesNotMatch(s.draft,/INTERNAL_ONLY/);
  for(const phase of ['won','lost']) assert.equal(run({phase}).sales.draft,'');
});

test('ROI reports loss, break-even and zero-volume cases without invented payback',()=>{
  const r=run().roi;
  assert.deepEqual([r.before,r.after,r.net,r.year,r.hours],[18700,12100,6600,67200,20]);
  assert.equal(r.months,12000/6600);
  assert.equal(run({initial:0}).roi.months,0);
  assert.equal(run({volume:0}).roi.net,-1000);
  assert.equal(run({volume:0}).roi.months,null);
  assert.equal(run({monthly:7600}).roi.months,null);
  assert.equal(run({assist:40}).roi.hours,-100/6);
  assert.equal(run({assist:40}).roi.months,null);
});
