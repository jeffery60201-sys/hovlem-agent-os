// SPDX-License-Identifier: MIT
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {spawnSync} = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const roles = require('./roles.js');
const {create, sample} = require('./engine.js');
const recording = require('./replay.js');
const {createAdvisor} = require('./advisor.js');

const start = (changes = {}, opts = {}) => create({input:{...sample(), ...changes}, ...opts});
async function review(flow) {
  const s = flow.snapshot();
  assert.equal(s.status, 'REVIEW');
  flow.approve(s.active, s.version);
  return flow.advance();
}
async function finish(flow) {
  await flow.advance();
  await review(flow);
  return review(flow);
}

test('all 19 recorded packets are unique, reachable and agree with the tool checks in this exercise', () => {
  const expected = new Map();
  const cases = [{}, {intent:'conditional'}, {intent:'option'}, {warehouseDays:50}, {warehouseDays:40},
    {sellCents:700}, {major:3}, {critical:1}, {receivedA:688}, {receivedA:688,makeup:12},
    {receivedA:688,makeup:13}, {fastRevision:'A'}];
  for (const changes of cases) {
    let prior = null;
    for (let i = 0; i < roles.order.length; i++) {
      const r = roles.evaluate(i, {...sample(),...changes}, prior);
      assert.equal(r.packet.role, roles.order[i]);
      assert.ok(r.packet.choices.some(c=>c.id === r.action));
      const key = JSON.stringify(r.packet);
      if (expected.has(key)) assert.equal(expected.get(key), r.action);
      expected.set(key, r.action);
      if (r.decision === 'HOLD') break;
      prior = r.handoff;
    }
  }
  assert.equal(expected.size, 19);
  assert.equal(recording.length, expected.size);
  for (const {packet,choice} of recording) {
    const key = JSON.stringify(packet);
    assert.equal(expected.get(key), choice);
    assert.ok(expected.delete(key));
  }
  assert.equal(expected.size, 0);
});
test('changed observations do not reuse old sales and sourcing advice', async () => {
  const s = await start({warehouseDays:46},{recording}).advance();
  assert.deepEqual(s.steps.slice(0,3).map(x=>x.source), ['rules','rules','replay']);
  const held = await start({intent:'conflict'},{recording}).advance();
  assert.equal(held.status, 'HOLD');
  assert.equal(held.steps[0].source, 'rules');
});
test('warehouse deadline changes the offer and total by USD 180', async () => {
  const flow = start();
  const before = (await flow.advance()).steps[1].handoff;
  assert.deepEqual([before.quoteId,before.arrivalDays,before.totalCents], ['Q-1048',43,666000]);
  flow.patch({warehouseDays:50});
  const after = (await flow.advance()).steps[1].handoff;
  assert.deepEqual([after.quoteId,after.arrivalDays,before.totalCents-after.totalCents], ['Q-1042',48,18000]);
  assert.equal((await start({fastRevision:'A'}).advance()).active, 'sourcing');
});
test('a one cent change crosses the margin floor without rounding', async () => {
  const flow = start({sellCents:833});
  const failed = await flow.advance();
  assert.equal(failed.status, 'HOLD');
  assert.equal(failed.steps[2].draft, '');
  flow.patch({sellCents:834});
  const pass = await flow.advance();
  assert.equal(pass.status, 'REVIEW');
  assert.match(pass.steps[2].draft,/8\.34/);
  assert.doesNotMatch(pass.steps[2].draft,/margin|cost|6\.25|5\.55|Q-1048/i);
});
test('a new inspection preserves the failed sample and requires fresh sign-off', async () => {
  const flow = start({major:3});
  await flow.advance();
  const fail = await review(flow);
  assert.equal(fail.status, 'HOLD');
  assert.throws(()=>flow.patch({major:1,inspection:1}), /new inspection/);
  assert.deepEqual(flow.snapshot(), fail);
  const edit = flow.patch({major:1});
  assert.equal(edit.input.inspection, 2);
  assert.deepEqual(edit.events.at(-1).changes, [
    {field:'inspection',before:1,after:2},{field:'major',before:3,after:1}
  ]);
  const pass = await flow.advance();
  assert.equal(pass.status,'REVIEW');
  assert.equal(pass.steps[3].handoff.lot,'LT-12-B / R2');
  assert.equal(pass.steps[2].approvedAt, fail.steps[2].approvedAt);
  assert.ok(pass.events.some(e=>e.choice === 'REINSPECT'));
  assert.throws(()=>flow.patch({inspection:1}));
  assert.equal((await review(flow)).status, 'COMPLETE');
});
test('reject and recheck never count as an approval', async () => {
  const flow = start();
  const first = await flow.advance();
  const returned = flow.reject(first.active,first.version,'Verify the supplier quote');
  assert.equal(returned.steps[2].draft,'');
  assert.equal(returned.steps[2].handoff,null);
  assert.equal(returned.events.at(-1).reviewVersion,first.version);
  flow.retry();
  const second = await flow.advance();
  assert.equal(second.status,'REVIEW');
  assert.throws(()=>flow.approve(first.active,first.version));
  assert.equal(second.events.some(e=>e.event==='APPROVE'), false);
});
test('a duplicate leaves 12 open, an overage stops the draft and the correct receipt closes the order', async () => {
  const flow = start({receivedA:688},{recording});
  const short = await finish(flow);
  const ledger = short.steps[4].handoff;
  assert.equal(short.status,'HOLD');
  assert.equal(ledger.open,12);
  assert.equal(ledger.received,1188);
  assert.equal(ledger.log[2].result,'retry');
  flow.patch({makeup:13});
  const over = await flow.advance();
  assert.equal(over.status,'HOLD');
  assert.equal(over.steps[4].handoff.pending,true);
  assert.equal(over.steps[4].draft,'');
  flow.patch({makeup:12});
  const end = await flow.advance();
  assert.equal(end.status,'COMPLETE');
  assert.equal(end.steps[4].handoff.open,0);
  assert.equal(end.steps[4].handoff.received,1200);
  assert.equal(end.events.filter(e=>e.event==='APPROVE').length,2);
});
test('five separate advisor requests receive scoped observations in order', async () => {
  const seen = [];
  const advisor = createAdvisor(async (_instruction, data)=>{
    seen.push(data);
    return [['OPEN_RFQ','Q-1048','REVIEW_PRICE','REVIEW_LOT','CLOSE'][seen.length-1]];
  });
  const s = await finish(start({}, {advisor}));
  assert.equal(s.status,'COMPLETE');
  assert.deepEqual(seen.map(p=>p.role),roles.order);
  assert.ok(s.steps.every(step=>step.source==='local'));
  assert.deepEqual(Object.keys(seen[0].observations),['email']);
  for (const p of seen.slice(3)) assert.doesNotMatch(JSON.stringify(p),/unitCents|sellCents|costCents|email/);
});
test('disagreement, invalid answers and service failures release no draft or next step', async () => {
  for (const advisor of [async ()=>'ESCALATE', async ()=>'FORCE', async ()=>{throw Error('service');}]) {
    const flow = start({}, {advisor});
    const s = await flow.advance();
    assert.equal(s.status,'HOLD');
    assert.equal(s.steps[0].draft,'');
    assert.equal(s.steps[0].handoff,null);
    assert.equal(s.steps[1].status,'WAITING');
    assert.throws(()=>flow.approve('sales',s.version));
  }
  const unsafe = await start({intent:'conditional'}, {advisor:async ()=>'OPEN_RFQ'}).advance();
  assert.equal(unsafe.status,'HOLD');
  assert.equal(unsafe.steps[0].handoff,null);
});
test('a pending model call cannot be raced by edits or another run', async () => {
  let release;
  const flow = start({}, {advisor:()=>new Promise(resolve=>{release=resolve;})});
  const pending = flow.advance();
  assert.throws(()=>flow.patch({sellCents:700}),/busy/);
  await assert.rejects(flow.advance(),/busy/);
  release('ESCALATE');
  assert.equal((await pending).status,'HOLD');
});
test('unsupported fields, out-of-range numbers and inconsistent defect counts fail validation', () => {
  for (const bad of [{warehouseDays:'45'},{intent:'approved'},{major:80,critical:1},{receivedA:701},
    {makeup:-1},{sellCents:875.1},{override:true},{inspection:0}]) assert.throws(()=>start(bad));
});
test('browser classic scripts load in page order and complete using recorded suggestions', async () => {
  const ctx = vm.createContext({});
  const read = p=>fs.readFileSync(path.join(__dirname,p),'utf8');
  for (const [,p] of read('index.html').matchAll(/<script defer src="([^"]+)"/g)) {
    if (p==='app.js') new vm.Script(read(p));
    else vm.runInContext(read(p),ctx,{filename:p});
  }
  const s = await finish(ctx.TradeTeam.create({recording:ctx.TeamTrial}));
  assert.equal(s.status,'COMPLETE');
  assert.ok(s.steps.every(step=>step.source==='replay'));
});
test('CLI stops by default, flags simulation and returns an error for a missing local model', () => {
  const run = (args, input='') => spawnSync(process.execPath,[path.join(__dirname,'cli.js'),...args],
    {encoding:'utf8',input,env:{...process.env,HOVLEM_OLLAMA_MODEL:''}});
  const first = JSON.parse(run([]).stdout);
  assert.equal(first.status,'REVIEW');
  assert.equal(first.reviewMode,'stop-at-gate');
  const simulated = JSON.parse(run(['--replay','--simulate-reviews']).stdout);
  assert.equal(simulated.status,'COMPLETE');
  assert.equal(simulated.reviewMode,'simulated');
  assert.deepEqual(simulated.events.filter(e=>e.event==='APPROVE').map(e=>e.reviewer),['simulation','simulation']);
  const short = JSON.parse(run(['--stdin','--simulate-reviews'],'{"receivedA":688}').stdout);
  assert.equal(short.status,'HOLD');
  assert.equal(short.active,'logistics');
  assert.equal(run(['--stdin'],'{"override":true}').status,2);
  const blocked = run(['--local','--simulate-reviews']);
  assert.equal(blocked.status,2);
  assert.equal(JSON.parse(blocked.stdout).status,'HOLD');
});
