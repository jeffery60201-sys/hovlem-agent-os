// SPDX-License-Identifier: MIT
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { openArchive } = require('./archive.js');
const desk = require('./core.js');

function sandbox(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hovlem-desk-'));
  const filename = path.join(dir, 'history.sqlite');
  const db = openArchive(filename);
  t.after(() => {
    db.close();
    fs.unlinkSync(filename);
    fs.rmdirSync(dir);
  });
  function cli(args, input = '', expected = 0) {
    const result = spawnSync(process.execPath, [require.resolve('./local.js'), ...args], {
      env: { ...process.env, HOVLEM_DESK_DIR: dir },
      input: typeof input === 'string' ? input : JSON.stringify(input),
      encoding: 'utf8', windowsHide: true, timeout: 15000,
    });
    assert.ifError(result.error);
    assert.equal(result.status, expected, result.stderr);
    if (expected === 0) return JSON.parse(result.stdout);
    assert.equal(result.stdout, '');
    assert.ok(!result.stderr.includes(dir));
  }
  return { db, cli };
}

test('CLI import survives reopening and ignores row and field order', t => {
  const { db, cli } = sandbox(t);
  const docs = cli(['sample']);
  const first = cli(['import'], docs);
  assert.equal(first.unchanged, false);
  assert.equal(first.check.ready, true);
  assert.equal(first.check.amountCents, 1050000);
  const shuffled = docs.reverse().map(row => Object.fromEntries(Object.entries(row).reverse()));
  const second = cli(['import'], shuffled);
  assert.equal(second.unchanged, true);
  assert.equal(second.id, first.id);
  assert.equal(db.load('PO-201').id, first.id);
  assert.equal(db.history().length, 1);

  docs.find(row => row.type === 'PI').unitCents++;
  const changed = cli(['import'], docs);
  assert.notEqual(changed.id, first.id);
  assert.equal(changed.check.ready, false);
  assert.deepEqual(changed.check.issues.map(issue => issue.code), ['PRICE']);
  const history = cli(['history', 'lt-12']);
  assert.deepEqual(history.map(row => [row.id, row.ready]), [[changed.id, false], [first.id, true]]);
  assert.deepEqual(db.history('po-201'), history);
  assert.deepEqual(db.history('PO-999'), []);
});

test('a new version starts unreviewed and rejects stale or mismatched evidence', async t => {
  const { db, cli } = sandbox(t);
  const docs = desk.sample();
  const first = db.save(docs);
  const review = await desk.open(db.load('PO-201').documents);
  const before = review.snapshot();
  assert.equal(before.phase, 'PRICE');
  db.record(first.id, before);
  const approved = await review.act('CONFIRM_PRICE', before.revision);
  db.record(first.id, approved);
  const audit = cli(['audit', String(first.id)]);
  assert.deepEqual(audit.map(entry => entry.phase), ['INSPECT', 'PRICE']);
  assert.deepEqual(audit[0].log.actions, approved.log);

  const revised = docs.map(row => row.type === 'PL' ? row : { ...row, unitCents: 880 });
  const second = cli(['import'], revised);
  assert.equal(second.check.ready, true);
  assert.equal(db.history()[0].lastPhase, null);
  assert.throws(() => db.record(first.id, approved), /newer document set/);
  assert.throws(() => db.record(second.id, approved), /differ/);
  assert.deepEqual(db.audit(second.id), []);
  assert.deepEqual(db.audit(first.id), audit);
  const restored = db.save(docs);
  assert.ok(restored.id > second.id);
  assert.deepEqual(db.audit(restored.id), []);
});

test('invalid input leaves the last stored order intact', t => {
  const { db, cli } = sandbox(t);
  const docs = desk.sample();
  db.save(docs);
  const original = db.load('PO-201');
  for (const bad of ['[', [...docs, docs[0]], [...docs, ...desk.sample(202)],
    [...docs.slice(0, 3), { ...docs[3], po: 'PO-202' }]]) {
    cli(['import'], bad, 2);
    assert.deepEqual(db.load('PO-201'), original);
    assert.equal(db.history().length, 1);
  }
});

test('prospect imports roll back together and prior contact or blocking suppresses drafts', t => {
  const { db, cli } = sandbox(t);
  const rows = cli(['lead-sample']);
  cli(['add-leads'], [rows[0], { ...rows[1], blocked: 'false' }], 2);
  assert.deepEqual(db.search(), []);
  assert.equal(cli(['add-leads'], rows).added, rows.length);
  assert.equal(db.addProspects(rows), 0);
  const [fresh] = cli(['leads', 'ALDERWICK']);
  assert.equal(fresh.status, 'NEW');
  assert.ok(fresh.draft.includes(fresh.company));
  const [known] = db.search('Pinehaven');
  assert.equal(known.status, 'CONTACTED');
  assert.equal(known.draft, '');
  const alias = { ...rows[0], company: 'Different alias', blocked: true,
    domain: 'https://WWW.ALDERWICK.EXAMPLE/catalog' };
  assert.equal(db.addProspects([alias]), 1);
  const [blocked] = cli(['leads', fresh.company]);
  assert.equal(blocked.status, 'BLOCKED');
  assert.equal(blocked.draft, '');
});
