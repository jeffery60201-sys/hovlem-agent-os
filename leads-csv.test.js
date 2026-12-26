// SPDX-License-Identifier: MIT
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const Pipeline = require('./pipeline.js');
const { template, parse, exportRows } = require('./leads-csv.js');
const today = '2028-02-29';

test('BOM template and company-only lists create editable deals', () => {
  const csv = template();
  assert.ok(csv.startsWith('\ufeffcompany,contact,market,channel,address,product,need,stage,next,date,amount,notes\r\n'));
  const { added, skipped } = parse(csv, [], today);
  assert.equal(skipped, 0);
  assert.equal(added.length, 1);
  assert.equal(added[0].date, today);
  assert.equal(added[0].amount, null);
  const [first, second] = parse('company\rA\rB').added;
  assert.equal(first.stage, 'lead');
  assert.equal(first.channel, 'email');
  assert.notEqual(first.id, second.id);
});

test('CSV handles quoted commas, quotes, line breaks, blanks and closed dates', () => {
  const csv = '\r\nCompany Name,Stage,Amount USD,Notes\r\n"Example, Co.",Won,0,"One\r\ntwo ""words"""\nB,RFQ,12.50,';
  const [a, b] = parse(csv, [], today).added;
  assert.equal(a.company, 'Example, Co.');
  assert.equal(a.notes, 'One\ntwo "words"');
  assert.equal(a.stage, 'won');
  assert.equal(a.date, '');
  assert.equal(a.amount, 0);
  assert.equal(b.amount, 12.5);
  assert.equal(b.date, today);
});

test('UTF-8 Chinese TSV maps headers and aliases while preserving embedded commas', () => {
  const csv = '\ufeff公司名稱\t管道\t聯絡人\t需求\t下次跟進\t階段\n商店\tIG\t採購主管\tA, B\t2029-11-01\t已報價';
  const [d] = parse(csv).added;
  assert.equal(d.company, '商店');
  assert.equal(d.contact, '採購主管');
  assert.equal(d.need, 'A, B');
  assert.equal(d.stage, 'quoted');
  assert.equal(d.channel, 'instagram');
  assert.equal(d.date, '2029-11-01');
});

test('dedupe is trimmed, case-insensitive and never overwrites a previous deal', () => {
  const existing = [{ company: ' Example ', product: 'Lamp', notes: 'preserve' }];
  const input = 'company,product\nEXAMPLE,LAMP\nExample,Hat\n Example , hat \nExample,';
  const { added, skipped } = parse(input, existing, today);
  assert.deepEqual(added.map(d => d.product), ['Hat', '']);
  assert.equal(skipped, 2);
  assert.deepEqual(existing, [{ company: ' Example ', product: 'Lamp', notes: 'preserve' }]);
});

test('flat export omits internal objects and protects spreadsheet text cells', () => {
  const deal = {
    company: '=1+2', contact: '@name', address: '+12345', need: '-3', market: "'+abc", notes: '\u200b＝1',
    amount: 140, history: [{ text: 'history marker' }], project: { title: 'project marker' }
  };
  const csv = exportRows([deal]);
  assert.doesNotMatch(csv, /marker/);
  for (const key of ['company', 'contact', 'address', 'need', 'market', 'notes']) {
    assert.ok(csv.includes("\"'" + deal[key] + '"'));
  }
  const [d] = parse(csv).added;
  for (const key of ['company', 'contact', 'address', 'need', 'market', 'notes', 'amount']) {
    assert.equal(d[key], deal[key]);
  }
});

test('invalid rows report physical line numbers and never mutate the destination', () => {
  const existing = [];
  for (const input of [
    'company,date\nA,2029-02-29', 'company,channel\nA,unknown',
    'company,stage\nA,unknown', 'company,amount\nA,0.001', 'company,amount\nA,1e3',
    'company,notes\nA', 'company\nA,extra', 'company\n"A"tail',
    'company\nUn"closed', 'company\n"unclosed', 'company,product\n,Missing'
  ]) assert.throws(() => parse(input, existing, today), /Line 2:/);
  assert.throws(() => parse('company,notes\nA,"a\nb"\nB', existing, today), /Line 4:/);
  for (const input of ['', 'company', 'company,buyer\nA,B', 'market\nUS', 'company,unknown\nA,B']) {
    assert.throws(() => parse(input, existing), /Line 1:/);
  }
  assert.deepEqual(existing, []);
});

test('only new entries count toward the limit of 1,000 records', () => {
  const existing = Array.from({ length:999 }, (_, i) => ({ company:'Example ' + i }));
  assert.equal(parse('company\nExample 1\nNew', existing).added.length, 1);
  assert.throws(() => parse('company\nNew\nOther', existing), /Line 3: Limit/);
  assert.equal(existing.length, 999);
});

test('classic browser script exposes LeadCSV with the same contract', () => {
  const sandbox = { Pipeline, crypto: globalThis.crypto };
  vm.runInNewContext(fs.readFileSync(require.resolve('./leads-csv.js'), 'utf8'), sandbox);
  assert.equal(sandbox.LeadCSV.parse(template(), [], today).added[0].date, today);
});
