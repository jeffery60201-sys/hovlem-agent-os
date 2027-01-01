// SPDX-License-Identifier: MIT
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { Readable, Writable } = require('node:stream');
const { session, serve } = require('./server.js');

const request = (id, method, params = {}) => ({ jsonrpc: '2.0', id, method, params });
const init = (version = '2025-11-25') => request(1, 'initialize', {
  protocolVersion: version, capabilities: {}, clientInfo: { name: 'lab-test', version: '1' }
});
const ready = { jsonrpc: '2.0', method: 'notifications/initialized' };
const call = (id, name, args) => request(id, 'tools/call', { name, arguments: args });
const question = { question: 'LT-12 燈數', revision: 'B' };
function started(core = {}) {
  const dispatch = session(core);
  dispatch(init());
  dispatch(ready);
  return dispatch;
}

test('negotiate the pinned protocol and require the initialized notification', () => {
  const dispatch = session({});
  assert.equal(dispatch(request('a', 'tools/list')).error.code, -32002);
  assert.equal(dispatch(request('b', 'initialize')).error.code, -32602);
  const result = dispatch(init('2099-01-01')).result;
  assert.equal(result.protocolVersion, '2025-11-25');
  assert.deepEqual(result.capabilities, { tools: { listChanged: false } });
  assert.deepEqual(dispatch(request(2, 'ping')).result, {});
  assert.equal(dispatch(request(3, 'tools/list')).error.code, -32002);
  assert.equal(dispatch(ready), null);
  assert.equal(dispatch({ ...init(), id: 4 }).error.code, -32600);
  assert.ok(dispatch(request(5, 'tools/list')).result);
});

test('list only the two read-only tools and reject unknown methods and tools', () => {
  const rpc = started();
  const list = rpc(request(2, 'tools/list')).result;
  assert.deepEqual(list.tools.map(t => t.name), ['quote_review', 'search_sop']);
  for (const tool of list.tools) {
    assert.equal(tool.inputSchema.additionalProperties, false);
    assert.equal(tool.annotations.readOnlyHint, true);
    assert.equal(tool.annotations.openWorldHint, false);
  }
  assert.equal(rpc(request(3, 'resources/list')).error.code, -32601);
  assert.equal(rpc(call(4, 'read_file', {})).error.code, -32602);
  assert.equal(rpc(request(5, 'tools/list', { cursor: 'unknown' })).error.code, -32602);
  assert.equal(rpc({ jsonrpc: '2.0', method: 'tools/call' }), null);
});

test('invalid IDs, batches and malformed protocol envelopes fail without calling tools', () => {
  const rpc = started();
  for (const message of [null, [], {}, request(null, 'ping'), request(0.5, 'ping'), request(true, 'ping')]) {
    assert.equal(rpc(message).error.code, -32600);
  }
  assert.equal(rpc(request(2, 'tools/call', null)).error.code, -32602);
  assert.equal(rpc(request(3, 'tools/call', { _meta: 'bad' })).error.code, -32602);
  assert.equal(rpc(request(4, 'tools/call', { name: 'search_sop', task: {} })).error.code, -32602);
});

test('reject extra fields, invalid counts, oversized text and blank questions before invoking core', () => {
  let calls = 0;
  const run = () => { calls++; return { status: 'REVIEW' }; };
  const rpc = started({ search: run, review: run });
  let id = 1;
  const invalid = [
    ...[0, -2, 366, 2.5, '45', true].map(warehouseDays => ({ text: 'sample', warehouseDays })),
    { text: 't'.repeat(8193), warehouseDays: 2 },
    { text: 'x', warehouseDays: 10, path: 'never.txt' },
    { text: 'a\u0000b', warehouseDays: 45 }, null
  ];
  for (const args of invalid) assert.equal(rpc(call(++id, 'quote_review', args)).result.isError, true);
  for (const args of [[], { ...question, revision: 'C' }, { ...question, question: ' ' },
    { ...question, question: 'q'.repeat(301) }, { ...question, url: 'unused' }]) {
    assert.equal(rpc(call(++id, 'search_sop', args)).result.isError, true);
  }
  assert.equal(calls, 0);
});

test('pass only arguments to core and return identical text and structured results', () => {
  const rows = [];
  const rpc = started({ search: input => { rows.push(input); return { status: 'NO_EVIDENCE', citations: [] }; } });
  const msg = call('x', 'search_sop', question);
  msg.params._meta = { progressToken: 19 };
  const response = rpc(msg);
  assert.equal(response.id, 'x');
  assert.deepEqual(rows, [question]);
  assert.equal(response.result.isError, false);
  assert.deepEqual(JSON.parse(response.result.content[0].text), response.result.structuredContent);
});

test('core failures keep local details out of stdout', () => {
  const rpc = started({ review() { throw new Error('internal path details'); } });
  const response = rpc(call(2, 'quote_review', { text: 'fixture', warehouseDays: 45 }));
  assert.equal(response.result.isError, true);
  assert.doesNotMatch(JSON.stringify(response), /internal path details|fixture/);
});

test('recover after malformed JSON, broken UTF-8 and a very long line, even across chunks', async () => {
  const chunks = [
    Buffer.from('{oops}\n'), Buffer.from([0xff, 10]), Buffer.alloc(65536, 65), Buffer.from('extra\n'),
    Buffer.from(JSON.stringify(init()) + '\r\n' + JSON.stringify(ready) + '\n')
  ];
  const body = Buffer.from(JSON.stringify(call('ok', 'search_sop', question)) + '\n');
  const split = body.indexOf(Buffer.from('燈')) + 1;
  chunks.push(body.subarray(0, split), body.subarray(split), Buffer.from('{"truncated"'));
  let output = '';
  const sink = new Writable({ write(chunk, encoding, done) { output += chunk.toString(); done(); } });
  await serve({ search: args => ({ status: 'FOUND', ...args }) }, Readable.from(chunks), sink);
  const replies = output.trim().split('\n').map(line => JSON.parse(line));
  assert.deepEqual(replies.map(r => r.error?.code ?? r.id), [-32700, -32700, -32600, 1, 'ok', -32700]);
  assert.equal(replies[4].result.structuredContent.question, question.question);
});

test('real stdio process checks the 45/50-day quote and returns a cited revision B answer', () => {
  const text = readFileSync(path.join(__dirname, '../ocr/sample.txt'), 'utf8');
  const messages = [init(), ready, request(2, 'tools/list'),
    call(3, 'quote_review', { text, warehouseDays: 45 }),
    call(4, 'quote_review', { text, warehouseDays: 50 }),
    call(5, 'search_sop', question), request(6, 'ping')];
  const proc = spawnSync(process.execPath, [path.join(__dirname, 'server.js')], {
    input: messages.map(x => JSON.stringify(x)).join('\n') + '\n',
    encoding: 'utf8', timeout: 10000, windowsHide: true
  });
  assert.equal(proc.status, 0, proc.stderr);
  assert.equal(proc.stderr, '');
  const replies = proc.stdout.trim().split('\n').map(line => JSON.parse(line));
  assert.deepEqual(replies.map(r => r.id), [1,2,3,4,5,6]);
  const [early, later, lookup] = replies.slice(2,5).map(r => r.result.structuredContent);
  assert.equal(early.status, 'HOLD');
  assert.equal(later.status, 'REVIEW');
  assert.equal(later.quote.id, 'Q-1042');
  assert.equal(lookup.status, 'FOUND');
  assert.ok(lookup.citations.some(c => c.id === 'SPEC-B'));
  assert.deepEqual(replies[5].result, {});
});
