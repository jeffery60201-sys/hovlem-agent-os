// SPDX-License-Identifier: MIT
// Real loopback workbench + ERP on ephemeral ports. Only synthetic records.
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { start } = require('./server.js');
const { randomUUID } = require('node:crypto');

async function fixture(t) {
  const root = await fs.realpath(os.tmpdir());
  const dir = await fs.mkdtemp(path.join(root, 'hovlem-api-'));
  const dbPath = path.join(dir, 'test.sqlite');
  let app;
  t.after(async () => {
    try { if (app) await app.close(); }
    finally {
      assert.equal(path.dirname(dir), root);
      assert.match(path.basename(dir), /^hovlem-api-[a-zA-Z0-9]+$/);
      await fs.rm(dir, {recursive: true, force: true, maxRetries: 3});
    }
  });
  app = await start({dbPath});
  async function post(route, cookie = '', data = {}, status = 200, extra = {}) {
    const binary = Buffer.isBuffer(data);
    const response = await fetch(app.url + '/api/' + route, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10000),
      headers: {
        'content-type': binary ? 'application/octet-stream' : 'application/json',
        'x-hovlem': 'workbench', origin: app.url,
        ...(cookie ? {cookie} : {}), ...extra
      },
      body: binary ? data : JSON.stringify(data)
    });
    const body = await response.json();
    assert.equal(response.status, status, route + ' expected ' + status +
      ', received ' + response.status + ' ' + (body.error || ''));
    assert.equal(response.headers.get('cache-control'), 'no-store');
    if (status >= 400) assert.equal(typeof body.error, 'string');
    const header = response.headers.get('set-cookie') || '';
    return {body, header, cookie: header.split(';')[0]};
  }
  return {
    post,
    state: async cookie => (await post('state', cookie)).body,
    async sample() {
      const response = await fetch(app.url + '/sample-po.txt', {redirect:'error'});
      assert.equal(response.status, 200);
      return Buffer.from(await response.arrayBuffer());
    },
    async restart() {
      await app.close();
      app = await start({dbPath});
    }
  };
}

const account = (company, username = 'operator') => ({
  company, username, password: randomUUID()
});
const order = () => ({
  poNumber:'PO-750', currency:'USD', declaredTotal:52,
  items:[{sku:'P-20', qty:10, price:5.20}]
});

test('workbench HTTP requires a valid session and same-origin API requests', async t => {
  const {post} = await fixture(t);
  await post('state', '', {}, 401);
  await post('orders', '', order(), 401);
  await post('extract', '', Buffer.from('fixture'), 401, {'x-file-type':'txt'});
  await post('demo', '', {}, 403, {origin:'https://example.invalid'});
  await post('demo', '', {}, 403, {'sec-fetch-site':'cross-site'});
  await post('demo', '', {}, 403, {'x-hovlem':''});
  await post('demo', '', {}, 415, {'content-type':'text/plain'});
  await post('demo', '', [], 400);
  const {cookie,header,body} = await post('demo');
  assert.equal(body.user.demo,true);
  assert.equal(body.user.role,'member');
  assert.equal(body.token, undefined);
  assert.match(header,/HttpOnly/i);
  assert.match(header,/SameSite=Strict/i);
  assert.match(cookie,/^hovlem_session=.+/);
  await post('orders', cookie, order(), 403, {origin:'https://example.invalid'});
  assert.deepEqual((await post('state',cookie)).body.orders,[]);
  const logout = await post('logout',cookie);
  assert.match(logout.header,/Max-Age=0/);
  await post('state',cookie,{},401);
});

test('demo imports the text fixture, rotates roles and sends an approved order to the ERP exactly once',async t => {
  const {post,state,sample} = await fixture(t);
  const {cookie:member} = await post('demo');
  const bytes = await sample();
  await post('extract',member,bytes,400,{'x-file-type':'csv'});
  const {body:parsed} = await post('extract',member,bytes,200,{'x-file-type':'txt'});
  assert.equal(parsed.method,'text');
  assert.equal(parsed.poNumber,'PO-782');
  assert.equal(parsed.total,2540);
  assert.deepEqual(parsed.items.map(x=>[x.sku,x.qty,x.price]),[['P-20',300,5.2],['P-21',200,4.9]]);
  assert.deepEqual((await state(member)).orders,[]);
  const input = {poNumber:parsed.poNumber,items:parsed.items,declaredTotal:parsed.total,currency:'USD'};
  await post('orders',member,input);
  await post('orders',member,input,409);
  const before = await state(member);
  const [pending] = before.orders;
  assert.equal(pending.status,'pending');
  assert.equal(pending.total,2540);
  assert.equal(pending.erpId,null);
  assert.deepEqual(before.inventory,[{sku:'P-20',qty:1000},{sku:'P-21',qty:800}]);
  const {id} = pending;
  await post('review',member,{id,decision:'approve'},403);
  await post('sync',member,{id},409);
  const {cookie:reviewer,body} = await post('role',member,{role:'reviewer'});
  assert.equal(body.user.role,'reviewer');
  assert.notEqual(reviewer,member);
  await post('state',member,{},401);
  await post('review',reviewer,{id,decision:'approve',note:'Checked the sample lines.'});
  await post('review',reviewer,{id,decision:'approve'},409);
  const approved = await state(reviewer);
  assert.equal(approved.orders[0].status,'approved');
  assert.notEqual(approved.orders[0].reviewedBy,pending.createdBy);
  assert.deepEqual(approved.inventory,before.inventory);
  await Promise.all([post('sync',reviewer,{id}),post('sync',reviewer,{id})]);
  const after = await state(reviewer);
  assert.equal(after.orders[0].status,'synced');
  assert.match(after.orders[0].erpId,/^SO-/);
  assert.deepEqual(after.inventory,[{sku:'P-20',qty:700},{sku:'P-21',qty:600}]);
  assert.equal(after.audit.filter(a=>a.action==='sync-erp').length,1);
  await post('sync',reviewer,{id});
  assert.deepEqual((await state(reviewer)).inventory,after.inventory);
});

test('HTTP order validation checks the document total and currency before creating a draft',async t => {
  const {post,state} = await fixture(t);
  const {cookie} = await post('demo');
  await post('orders',cookie,{...order(),declaredTotal:52.01},409);
  await post('orders',cookie,{...order(),currency:'EUR'},400);
  await post('orders',cookie,{...order(),items:[]},400);
  assert.deepEqual((await state(cookie)).orders,[]);
});

test('a rejected order cannot sync, and insufficient inventory rolls back both lines', async t => {
  const {post,state} = await fixture(t);
  let {cookie} = await post('demo');
  const before = await state(cookie);
  await post('orders',cookie,order());
  const returned = (await state(cookie)).orders[0];
  cookie = (await post('role',cookie,{role:'reviewer'})).cookie;
  await post('review',cookie,{id:returned.id,decision:'reject',note:'Different quantity'});
  await post('sync',cookie,{id:returned.id},409);
  cookie = (await post('role',cookie,{role:'member'})).cookie;
  await post('orders',cookie,{
    ...order(), declaredTotal:853,
    items:[...order().items,{sku:'P-21',qty:801,price:1}]
  });
  const pending = (await state(cookie)).orders.find(x=>x.status==='pending');
  cookie = (await post('role',cookie,{role:'reviewer'})).cookie;
  await post('review',cookie,{id:pending.id,decision:'approve'});
  await post('sync',cookie,{id:pending.id},409);
  const after = await state(cookie);
  assert.deepEqual(after.inventory,before.inventory);
  assert.equal(after.orders.find(x=>x.id===returned.id).status,'rejected');
  assert.equal(after.orders.find(x=>x.id===pending.id).status,'approved');
  assert.ok(after.orders.every(x=>x.erpId===null));
});

test('company login, teammate approval and session checks isolate documents, orders and inventory',async t => {
  const {post,state,restart} = await fixture(t);
  const owner = account('Company A');
  const {cookie:a} = await post('register','',owner);
  await post('role',a,{role:'reviewer'},403);
  const teammate = account('Company A','review-team');
  await post('users',a,{...teammate,role:'reviewer'});
  await post('documents',a,{title:'Internal QC',text:'Verify purple labels before releasing cartons.'});
  await post('orders',a,order());
  const companyA = await state(a);
  const id = companyA.orders[0].id;
  await post('review',a,{id,decision:'approve'},403);
  await post('login','',{...owner,password: randomUUID()},401);
  const {cookie:b} = await post('register','',account('Company B'));
  const companyB = await state(b);
  assert.deepEqual(companyB.orders,[]);
  assert.deepEqual(companyB.documents,[]);
  assert.equal(companyB.users.length,1);
  assert.ok(!JSON.stringify(companyB).includes('Internal QC'));
  await post('review',b,{id,decision:'approve'},404);
  await post('sync',b,{id},404);
  await post('answer',b,{source:'own',question:'purple labels'},400);
  await post('orders',b,order());
  assert.notEqual((await state(b)).orders[0].id,id);
  const {cookie:reviewer} = await post('login','',teammate);
  await post('review',reviewer,{id,decision:'approve'});
  await post('sync',reviewer,{id});
  assert.deepEqual((await state(b)).inventory,companyB.inventory);
  await post('logout',reviewer);
  await post('state',reviewer,{},401);
  await restart();
  const loggedIn = await post('login','',owner);
  const reopened = await state(loggedIn.cookie);
  assert.equal(reopened.orders[0].status,'synced');
  assert.equal(reopened.inventory.find(x=>x.sku==='P-20').qty,990);
  assert.equal(reopened.documents[0].title,'Internal QC');
  assert.equal(reopened.documents[0].text,undefined);
});

test('working SOP retrieval and quote estimates are grounded in the selected data',async t => {
  const {post,state} = await fixture(t);
  const {cookie} = await post('demo');
  const doc = {title:'Shift handoff',text:'Document inspection readings.\nFor purple labels, hold cartons for a second check.'};
  await post('documents',cookie,doc);
  await post('documents',cookie,doc,409);
  await post('answer',cookie,{source:'unknown',question:'purple labels'},400);
  const own = await post('answer',cookie,{source:'own',question:'purple labels'});
  assert.equal(own.body.mode,'extractive');
  assert.equal(own.body.citations[0].section,'L2');
  assert.equal(own.body.citations[0].title,doc.title);
  assert.equal(own.body.citations[0].excerpt,doc.text.split('\n')[1]);
  const outside = await post('answer',cookie,{source:'own',question:'P-20 B 版孔徑'});
  assert.equal(outside.body.mode,'abstain');
  const sample = await post('answer',cookie,{source:'example',question:'P-20 B 版孔徑'});
  assert.match(sample.body.answer,/12\.05/);
  const request = {...(await state(cookie)).sampleRequest,qty:400};
  await post('suggest',cookie,{source:'own',request},400);
  await post('suggest',cookie,{source:'own',request,history:[]},400);
  const standard = await post('suggest',cookie,{source:'example',request});
  assert.equal(standard.body.unitPrice,5.1);
  assert.equal(standard.body.total,2040);
  const history = [{...request,id:'TEST-1',price:6.12}];
  const ownQuote = await post('suggest',cookie,{source:'own',request,history});
  assert.equal(ownQuote.body.unitPrice,6.12);
  assert.equal(ownQuote.body.total,2448);
  const changed = await post('suggest',cookie,{source:'own',request:{...request,revision:'Y'},history});
  assert.equal(changed.body.status,'requote');
  assert.equal(changed.body.total,null);
});
