// SPDX-License-Identifier: MIT
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const { mkdtempSync, rmSync } = require('node:fs');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const http = require('node:http');
const { createStore } = require('./index.js');

function fresh(t) {
  const s = createStore(':memory:');
  t.after(() => s.close());
  return s;
}
const password = () => randomBytes(18).toString('base64url');
const fixture = () => ({
  poNumber: 'PO-782',
  items: [{ sku:'P-20', qty:300, price:5.20 }, { sku:'P-21', qty:200, price:4.90 }]
});
const rejects = (promise, status) => assert.rejects(promise, { status });
const initial = [{ sku:'P-20', qty:1000 }, { sku:'P-21', qty:800 }];
async function approved(s, data = fixture()) {
  const actor = await s.demo();
  const { id } = await s.createOrder(actor.token, data);
  const { token } = await s.switchDemo(actor.token, 'reviewer');
  await s.review(token, id, 'approve', 'Both lines confirmed.');
  return { token, id };
}

test('registration and login use tenant-scoped credentials and exclude hashes from state', async t => {
  const s = fresh(t);
  const a = { company:'Windmill', username:'Lee', password:password() };
  const b = { ...a, company:'Pine', password:password() };
  const first = await s.register(a);
  const second = await s.register(b);
  assert.equal(first.user.role, 'admin');
  assert.equal(first.user.demo, false);
  assert.notEqual(first.user.id, second.user.id);
  await rejects(s.login({ ...a, password:b.password }), 401);
  await rejects(s.login({ ...b, username:'Unknown' }), 401);
  await rejects(s.register({ ...a, company:' windmill ' }), 409);
  await rejects(s.register({ ...a, company:'Test', password:'123' }), 400);
  const { token, user } = await s.login({ ...a, company:' WINDMILL ', username:'lee' });
  assert.deepEqual(user,first.user);
  const state = await s.state(token);
  assert.equal(state.users.length,1);
  assert.equal(JSON.stringify(state).includes(a.password),false);
  assert.equal(JSON.stringify(state).includes(token),false);
  for (const u of [state.user,...state.users]) {
    assert.deepEqual(Object.keys(u).sort(),['company','demo','id','role','username']);
  }
  await rejects(s.switchDemo(token,'reviewer'),403);
  await s.logout(token);
  await rejects(s.user(token),401);
  assert.deepEqual(await s.user(first.token),first.user);
});

test('only admins manage accounts and a reviewer cannot approve a self-created order', async t => {
  const s = fresh(t);
  const { token: admin } = await s.register({ company:'Demo Factory', username:'Shop', password:password() });
  const reviewer = { company:'Demo Factory', username:'QA', password:password(), role:'reviewer' };
  await s.addUser(admin,reviewer);
  await rejects(s.addUser(admin,{ ...reviewer, username:'qa' }),409);
  await rejects(s.addUser(admin,{ ...reviewer, username:'Root', role:'admin' }),400);
  const { token } = await s.login(reviewer);
  await rejects(s.addUser(token,{ ...reviewer, username:'Other' }),403);
  const order = await s.createOrder(token,fixture());
  await rejects(s.review(token,order.id,'approve'),403);
  await rejects(s.review(admin,order.id,'accept'),400);
  const decision = await s.review(admin,order.id,'approve');
  assert.equal(decision.reviewedBy,'Shop');
  assert.equal(decision.createdBy,'QA');
  await rejects(s.review(admin,order.id,'reject'),409);
});

test('demo role switch rotates tokens and is limited to that isolated pair of roles', async t => {
  const s = fresh(t);
  const a = await s.demo();
  const b = await s.demo();
  assert.notEqual(a.user.company,b.user.company);
  await rejects(s.switchDemo(a.token,'admin'),400);
  await rejects(s.addUser(a.token,{ role:'reviewer' }),403);
  await rejects(s.login({ company:a.user.company, username:a.user.username, password:password() }),401);
  const next = await s.switchDemo(a.token,'reviewer');
  assert.notEqual(a.token,next.token);
  assert.equal(next.user.company,a.user.company);
  assert.equal(next.user.role,'reviewer');
  await rejects(s.state(a.token),401);
  assert.equal((await s.user(b.token)).role,'member');
  await s.logout(next.token);
  await rejects(s.user(next.token),401);
});

test('sessions expire after eight hours, and expired demo data can be reclaimed', async t => {
  const s = fresh(t);
  const { token } = await approved(s);
  const now = Date.now();
  t.mock.method(Date,'now',()=>now + 8 * 60 * 60 * 1000);
  await rejects(s.state(token),401);
  const other = await s.demo();
  assert.equal((await s.state(other.token)).orders.length,0);
  await rejects(s.user(null),401);
});

test('documents, audit records, orders, and stock cannot cross workspaces', async t => {
  const s = fresh(t);
  const actor = await s.demo();
  const doc = await s.addDocument(actor.token,{ title:'QC Rev B',text:'孔徑'.repeat(20000) });
  assert.equal(doc.text.length,40000);
  await rejects(s.addDocument(actor.token,{ title:doc.title,text:'Other data' }),409);
  await rejects(s.addDocument(actor.token,{ title:'Empty',text:'  ' }),400);
  await rejects(s.addDocument(actor.token,{ title:'Too long',text:'x'.repeat(100001) }),400);
  const order = await s.createOrder(actor.token,fixture());
  const { token } = await approved(s);
  await rejects(s.review(token,order.id,'approve'),404);
  await rejects(s.sync(token,order.id),404);
  const recipient = await s.state(token);
  assert.deepEqual(recipient.documents,[]);
  assert.ok(!JSON.stringify(recipient.audit).includes(doc.title));
  assert.ok(!recipient.orders.some(o=>o.id===order.id));
  assert.deepEqual((await s.state(actor.token)).documents,[doc]);
});

test('validated order snapshots recalculate cents and reject contradictory declared totals', async t => {
  const s = fresh(t);
  const { token } = await s.demo();
  const base = fixture();
  const o = await s.createOrder(token,{
    poNumber:' cents-01 ', items:[{ sku:'p-20',qty:'3',price:'0.29',amount:99 }],
    total:99,declaredTotal:'0.87',status:'approved',reviewedBy:'someone'
  });
  assert.equal(o.poNumber,'CENTS-01');
  assert.equal(o.status,'pending');
  assert.equal(o.reviewedBy,null);
  assert.equal(o.total,0.87);
  assert.equal(o.items[0].amount,0.87);
  await rejects(s.createOrder(token,{...base,declaredTotal:2539.99}),409);
  for (const data of [
    { ...base, currency:'EUR' }, { ...base, poNumber:'PO\n1' }, { ...base, items:[] },
    { ...base, items:[base.items[0],base.items[0]] },{ ...base, items:[null] },
    ...[{ qty:0 },{ qty:1.5 },{ price:0 },{ price:'1.001' },{ price:NaN },{ sku:'?'}]
      .map(p=>({...base,items:[{...base.items[0],...p}]}))
  ]) await rejects(s.createOrder(token,data),400);
  const final = await s.createOrder(token,{...base,declaredTotal:2540});
  assert.equal(final.total,2540);
  await rejects(s.createOrder(token,{...base,poNumber:'po-782'}),409);
});

test('rejected orders are retained, cannot sync and can be submitted as a new revision', async t => {
  const s = fresh(t);
  const a = await s.demo();
  const pending = await s.createOrder(a.token,fixture());
  await rejects(s.sync(a.token,pending.id),409);
  await rejects(s.review(a.token,pending.id,'approve'),403);
  const b = await s.switchDemo(a.token,'reviewer');
  await s.review(b.token,pending.id,'reject','Correct quantity');
  await rejects(s.sync(b.token,pending.id),409);
  const c = await s.switchDemo(b.token,'member');
  const updated = fixture();
  updated.items[0].qty = 200;
  const revised = await s.createOrder(c.token,updated);
  const { orders } = await s.state(c.token);
  assert.equal(orders.length,2);
  assert.equal(orders[0].id,revised.id);
  assert.equal(orders[1].note,'Correct quantity');
  assert.equal(orders[1].items[0].qty,300);
  assert.equal(orders[0].items[0].qty,200);
});

test('concurrent ERP retries create one sale and consume stock just once', async t => {
  const s = fresh(t);
  const other = await s.demo();
  const { id,token } = await approved(s);
  const results = await Promise.all([s.sync(token,id),s.sync(token,id),s.sync(token,id)]);
  assert.equal(results[0].status,'synced');
  assert.ok(results.every(r=>r.erpId && r.erpId===results[0].erpId));
  const state = await s.state(token);
  assert.deepEqual(state.inventory,[{sku:'P-20',qty:700},{sku:'P-21',qty:600}]);
  assert.equal(state.audit.filter(log=>log.action==='sync-erp').length,1);
  assert.deepEqual((await s.state(other.token)).inventory,initial);
  await s.logout(token);
});

test('multiple approved orders cannot oversell the same stock', async t => {
  const s = fresh(t);
  const a = await s.demo();
  const data = fixture();
  data.items[0].qty=700;
  const orders = [await s.createOrder(a.token,data), await s.createOrder(a.token,{...data,poNumber:'PO-783'})];
  const b = await s.switchDemo(a.token,'reviewer');
  for (const order of orders) await s.review(b.token,order.id,'approve');
  const outcomes = await Promise.allSettled(orders.map(o=>s.sync(b.token,o.id)));
  assert.equal(outcomes.filter(result=>result.status==='fulfilled').length,1);
  assert.equal(outcomes.find(result=>result.status==='rejected').reason.status,409);
  assert.deepEqual((await s.state(b.token)).inventory,[{sku:'P-20',qty:300},{sku:'P-21',qty:600}]);
});

test('ERP refuses an insufficient or unknown second line without partially consuming the first', async t => {
  const s = fresh(t);
  for (const change of [{qty:801},{sku:'UNKNOWN'}]) {
    const po = fixture();
    Object.assign(po.items[1],change);
    const {token,id} = await approved(s,po);
    await rejects(s.sync(token,id),409);
    const state = await s.state(token);
    assert.deepEqual(state.inventory,initial);
    assert.equal(state.orders[0].status,'approved');
    assert.equal(state.orders[0].erpId,null);
    assert.ok(state.audit.some(log=>log.action==='sync-error'));
  }
});

test('ERP does not expose inventory without its private service credential', async t => {
  const s = fresh(t);
  const { port } = await s.startERP();
  const status = await new Promise((resolve,reject)=>{
    http.get({ host:'127.0.0.1',port,path:'/v1/inventory',agent:false }, res=>{
      res.resume();
      resolve(res.statusCode);
    }).on('error',reject);
  });
  assert.equal(status,401);
  assert.equal((await s.startERP()).port,port);
});

test('a restart keeps orders and deduplication records, and stores no plaintext login or token', async t => {
  const dir = mkdtempSync(join(tmpdir(),'hovlem-core-'));
  const file = join(dir,'example.sqlite');
  const cred = {company:'Fictional Lab',username:'Reviewer',password:password()};
  let s = createStore(file);
  t.after(async()=>{await s.close();rmSync(dir,{recursive:true,force:true});});
  const admin = await s.register(cred);
  const member = {...cred,username:'Member',role:'member',password:password()};
  await s.addUser(admin.token,member);
  const session = await s.login(member);
  const {id} = await s.createOrder(session.token,fixture());
  await s.review(admin.token,id,'approve');
  const sent = await s.sync(session.token,id);
  await s.close();
  const db = new DatabaseSync(file,{readOnly:true});
  try {
    const users = db.prepare('SELECT password FROM users').all();
    assert.equal(users.length,2);
    assert.ok(users.every(u=>u.password!==cred.password && u.password!==member.password));
    assert.ok(db.prepare('SELECT digest FROM sessions').all().every(r=>r.digest!==session.token&&r.digest!==admin.token));
  } finally { db.close(); }
  s = createStore(file);
  const result = await s.login(cred);
  assert.equal((await s.sync(result.token,id)).erpId,sent.erpId);
  assert.equal((await s.state(result.token)).inventory[0].qty,700);
});
