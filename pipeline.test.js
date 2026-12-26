// SPDX-License-Identifier: MIT
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const pipeline = require('./pipeline.js');
const sample = require('./example.json');
const { normalize, queue, due, closed, shift, snapshot, restore, draft } = pipeline;

function deal(fields = {}) {
  return { id: 's-01', company: 'Birch Trading', ...fields };
}

test('local today, leap days and shifts across DST use calendar dates', () => {
  const now = new Date();
  assert.equal(pipeline.today(), [
    now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')
  ].join('-'));
  assert.equal(shift('2028-02-28', 1), '2028-02-29');
  assert.equal(shift('2028-03-01', -1), '2028-02-29');
  assert.equal(shift('2026-12-30', 3), '2027-01-02');
  assert.equal(shift('2026-03-08', 1), '2026-03-09');
  assert.equal(shift('2026-11-01', 1), '2026-11-02');
  for (const invalid of ['2026-02-29', '2026-11-31', '2026-15-02', '2026-2-4', '0000-01-01', null]) {
    assert.throws(() => shift(invalid, 1));
    assert.throws(() => normalize(deal({ date: invalid })));
  }
  assert.throws(() => shift('2026-01-01', 0.5));
  assert.throws(() => shift('9999-12-31', 1));
});

test('follow-ups include unscheduled leads and keep both closed outcomes last', () => {
  const input = [
    deal({ id: 'a', date: '2027-01-05' }),
    deal({ id: 'b', date: '2026-12-26' }),
    deal({ id: 'c', date: '2026-01-02', stage: 'won' }),
    deal({ id: 'd', date: '2026-12-23', stage: 'rfq' }),
    deal({ id: 'e', date: '2026-12-22' }),
    deal({ id: 'f', stage: 'negotiating' }),
    deal({ id: 'g', date: '2026-02-01', stage: 'lost' })
  ];
  const day = '2026-12-26';
  const sorted = queue(input, day);
  assert.deepEqual(sorted.map(r => r.id), ['e', 'd', 'b', 'f', 'a', 'c', 'g']);
  assert.deepEqual(sorted.map(r => due(r, day)), [
    'overdue', 'overdue', 'today', 'unset', 'later', 'closed', 'closed'
  ]);
  assert.equal(input[0].id, 'a');
  assert.equal(sorted[0], input[4]);
  assert.equal(closed('quoted'), false);
  assert.equal(closed('won'), true);
  assert.equal(closed('lost'), true);
});

test('normalization fills defaults and retains only known fields', () => {
  assert.deepEqual(normalize(deal({ company: ' Birch Trading ', extra: 55 })), {
    id: 's-01', company: 'Birch Trading', contact: '', channel: 'email', address: '', market: '',
    product: '', need: '', stage: 'lead', next: '', date: '', amount: null, notes: '', history: [], project: null
  });
  assert.equal(normalize(deal({ need: '外箱\r\n尺寸' })).need, '外箱\n尺寸');
  for (const amount of [0, 0.29, 6854.95, 1e12]) assert.equal(normalize(deal({ amount })).amount, amount);
});

test('invalid records, unsafe text and malformed history or project throw', () => {
  for (const overrides of [
    { id: 'has spaces' }, { id: '../x' }, { id: 'a'.repeat(81) }, { company: '' },
    { company: 'x'.repeat(101) }, { channel: 'unknown' }, { stage: 'postponed' },
    { amount: -0.01 }, { amount: 0.001 }, { amount: 1e-8 }, { amount: NaN }, { amount: '20' },
    { amount: 1e12 + 1 }, { notes: '\u0000' }, { need: 'x'.repeat(501) },
    { contact: 'A\nB' }, { address: 'one\ttwo' }, { product: 'lamp\u202e' }, { next: null },
    { history: 0 }, { history: [null] }, { history: [{ date: '', stage: 'rfq', text: 'ok' }] },
    { history: [{ date: '2026-01-01', stage: 'lead', text: ' ' }] },
    { project: { ...sample, quotes: [] } }
  ]) assert.throws(() => normalize(deal(overrides)), Error);
});

test('backup and restore make independent copies with linked quotes and dated notes', () => {
  const project = structuredClone(sample);
  project.quotes[0].unrecognized = 'omit';
  project.unrecognized = 'omit';
  const history = [{ date: '2026-12-26', stage: 'qualified', text: 'Review terms\nCheck freight', ignored: 'omit' }];
  const backup = snapshot([deal({ history, project, amount: 1250.75 })]);
  assert.equal(backup.version, 1);
  assert.doesNotMatch(JSON.stringify(backup), /omit/);
  const [output] = restore(backup);
  assert.deepEqual(output.project, sample);
  assert.equal(output.history[0].text, history[0].text);
  output.project.quotes[0].name = 'Changed';
  output.history[0].text = 'Changed';
  assert.deepEqual(backup.deals[0].project, sample);
  assert.equal(backup.deals[0].history[0].text, history[0].text);
  assert.deepEqual(restore(snapshot([])), []);
});

test('a partial, duplicate, oversized or unsupported backup is rejected as a whole', () => {
  assert.throws(() => restore(null));
  assert.throws(() => restore({ version: 2, deals: [] }));
  assert.throws(() => restore({ version: 1, deals: [deal(), { id: 'broken' }] }));
  assert.throws(() => snapshot([deal(), deal()]));
  assert.throws(() => snapshot(Array(4)));
  const items = Array.from({ length: 1000 }, (_, id) => deal({ id: String(id) }));
  assert.equal(snapshot(items).deals.length, 1000);
  assert.throws(() => snapshot([...items, deal()]));
});

test('buyer drafts vary by stage and channel and omit private details', () => {
  const fields = {
    contact: 'Robin', product: 'LED trees', need: 'private', address: 'private',
    notes: 'private', next: 'private', market: 'private', amount: 9999, project: sample,
    history: [{ date: '2026-12-26', stage: 'lead', text: 'private' }]
  };
  const texts = new Set();
  for (const stage of pipeline.stages) {
    for (const channel of ['email', 'linkedin', 'whatsapp', 'instagram', 'other']) {
      const text = draft(deal({ ...fields, stage, channel }));
      if (closed(stage)) {
        assert.equal(text, '');
        continue;
      }
      assert.match(text, /Hi Robin,/);
      assert.match(text, /LED trees/);
      assert.doesNotMatch(text, /private|Cedar Works|Pine Studio|Moss Supply|9999|LED lantern|s-01/);
      if (stage === 'lead' || stage === 'contacted') assert.match(text, /one-page checklist/);
      if (channel === 'email') {
        assert.match(text, /^Subject: /);
        texts.add(text);
      } else assert.doesNotMatch(text, /Subject:|\n/);
    }
  }
  assert.equal(texts.size, 6);
  assert.match(draft(deal()), /Hi Birch Trading team,/);
});

test('browser classic script uses the same quote engine and does not need Node', () => {
  const sandbox = {};
  for (const file of ['./engine.js', './pipeline.js']) {
    vm.runInNewContext(fs.readFileSync(require.resolve(file), 'utf8'), sandbox);
  }
  assert.equal(sandbox.Pipeline.draft(deal({ project: sample })), draft(deal()));
  assert.throws(() => sandbox.Pipeline.normalize(deal({ project: {} })));
});
