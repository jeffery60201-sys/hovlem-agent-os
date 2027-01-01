// SPDX-License-Identifier: MIT
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { assess, lookup, open, sample } = require('./core.js');

// Hand-entered fixture independent of the sample generator and policy constants.
function documents(unitCents = 875) {
  const item = { po: 'PO-419', sku: 'LT-12', revision: 'B' };
  const order = { ...item, quantity: 1200, unitCents, currency: 'USD', terms: 'FOB Yantian' };
  return [
    { type: 'PO', id: 'PO-419', ...order },
    { type: 'PI', id: 'PI-419', ...order },
    { type: 'PL', id: 'PL-A-419', ...item, batch: 'A', quantity: 700 },
    { type: 'PL', id: 'PL-B-419', ...item, batch: 'B', quantity: 500 },
  ];
}

const step = (snapshot, role) => snapshot.state.steps.find(row => row.role === role);
const act = (session, action, values) => session.act(action, session.snapshot().revision, values);
const pass = { major: 2, critical: 0 };
const full = { a: 700, b: 500 };

async function disallow(session, action, values) {
  const before = session.snapshot();
  await assert.rejects(act(session, action, values));
  assert.deepEqual(session.snapshot(), before, action + ' changed a rejected transaction');
}

test('the PO determines integer USD cents, regardless of document order', () => {
  const rows = documents();
  assert.deepEqual(sample(419), rows);
  const check = assess(rows.reverse());
  assert.equal(check.ready, true);
  assert.deepEqual(check.issues, []);
  assert.equal(check.po, 'PO-419');
  assert.equal(check.packed, 1200);
  assert.equal(check.amountCents, 1050000);
  assert.equal(check.unitCents, 875);
  assert.equal(assess(documents(834)).amountCents, 1000800);
  rows[3].currency = 'EUR';
  assert.equal(assess(rows).amountCents, null);
  assert.equal(check.documents[3].currency, 'USD');
});

test('a one-cent discrepancy, wrong revision, quantity, terms or link blocks the entire case', async () => {
  for (const [index, change, code, ref] of [
    [1, { unitCents: 874 }, 'PRICE', 'PRICE-01'],
    [0, { revision: 'A' }, 'SPEC', 'SPEC-B'],
    [1, { revision: 'A' }, 'SPEC', 'SPEC-B'],
    [2, { revision: 'A' }, 'SPEC', 'SPEC-B'],
    [3, { sku: 'LT-99' }, 'SPEC', 'SPEC-B'],
    [0, { quantity: 900 }, 'QUANTITY', 'ORDER-12'],
    [1, { quantity: 1199 }, 'QUANTITY', 'ORDER-12'],
    [1, { terms: 'EXW' }, 'TERMS', 'TERMS-07'],
    [1, { currency: 'EUR' }, 'TERMS', 'TERMS-07'],
    [1, { po: 'PO-420' }, 'PO_LINK', 'DOC-01'],
    [3, { po: 'PO-420' }, 'PO_LINK', 'DOC-01'],
  ]) {
    const rows = documents();
    Object.assign(rows[index], change);
    const result = assess(rows);
    assert.equal(result.ready, false);
    assert.ok(result.issues.some(issue => issue.code === code && issue.ref === ref), code);
    assert.ok(lookup(ref).some(hit => hit.id === ref && hit.text));
    const session = await open(rows);
    assert.equal(session.snapshot().phase, 'DOCUMENTS');
    assert.equal(session.snapshot().state, null);
    await disallow(session, 'CONFIRM_PRICE');
  }
});

test('duplicate IDs, missing documents and multiple lists for one batch cannot be counted', () => {
  const rows = documents();
  assert.throws(() => assess([...rows, { ...rows[2], id: 'PL-a-419' }]), /duplicate/i);
  for (let i = 0; i < rows.length; i++) {
    const missing = assess(rows.filter((_, index) => index !== i));
    assert.equal(missing.ready, false);
    assert.ok(missing.issues.some(issue => issue.code === 'COUNT'));
    if (i >= 2) assert.equal(missing.packed, null);
    const extraId = rows[i].type + '-EXTRA';
    const duplicate = { ...rows[i], id: extraId };
    if (i === 0) duplicate.po = extraId;
    const extra = assess([...rows, duplicate]);
    assert.equal(extra.ready, false);
    assert.ok(extra.issues.some(issue => issue.code === 'COUNT'));
  }
});

test('a correct total cannot conceal quantities assigned to the wrong batches', async () => {
  const rows = documents();
  rows[2].quantity = 500;
  rows[3].quantity = 700;
  const result = assess(rows);
  assert.equal(result.packed, 1200);
  assert.equal(result.ready, false);
  assert.equal(result.issues.filter(issue => issue.code === 'PACK' && issue.ref === 'PACK-01').length, 2);
  const session = await open(rows);
  await disallow(session, 'RELEASE');
  await disallow(session, 'RECEIPT', full);
});

test('document imports reject malformed values and cannot inject stored decisions', async () => {
  for (const input of [null, [], [null], Array(65).fill(documents()[0])]) assert.throws(() => assess(input));
  for (const [index, change] of [
    [0, { quantity: 0 }], [1, { unitCents: 875.1 }], [1, { unitCents: '875' }],
    [1, { unitCents: Infinity }], [0, { id: 'PO-999' }], [2, { batch: 'C' }],
    [2, { quantity: 700.5 }], [3, { id: '<script>' }], [1, { type: 'RECEIPT' }],
    [0, { approved: true }], [3, { phase: 'CLOSED' }], [1, { amountCents: 1050000 }],
  ]) {
    const rows = documents();
    Object.assign(rows[index], change);
    assert.throws(() => assess(rows));
  }
  for (const days of [0, 366, '45', 45.5, NaN]) await assert.rejects(open(documents(), { days }));
  for (const n of [0, 100000, '1']) assert.throws(() => sample(n));
});

test('deadline and unrounded margin gates apply before human price review', async () => {
  // Fast quote costs 555 cents plus 70 overhead. 833 cents misses 25% by a fraction.
  for (const [days, price, role] of [[42, 875, 'sourcing'], [43, 833, 'pricing']]) {
    const session = await open(documents(price), { days });
    const snapshot = session.snapshot();
    assert.equal(snapshot.phase, 'HOLD');
    assert.equal(snapshot.state.active, role);
    assert.equal(step(snapshot, role).handoff, null);
    await disallow(session, 'CONFIRM_PRICE');
    await disallow(session, 'RETRY');
  }
  for (const [days, price, quote] of [[43, 834, 'Q-1048'], [48, 814, 'Q-1042']]) {
    const snapshot = (await open(documents(price), { days })).snapshot();
    assert.equal(snapshot.phase, 'PRICE');
    assert.equal(step(snapshot, 'sourcing').handoff.quoteId, quote);
  }
});

test('failed reports force reinspection, incrementing R1 onward even for repeated results', async () => {
  const session = await open(documents());
  const start = await act(session, 'CONFIRM_PRICE');
  assert.equal(start.phase, 'INSPECT');
  assert.equal(start.state.input.inspection, undefined);
  for (const [index, values] of [
    { major: 3, critical: 0 }, { major: 3, critical: 0 }, { major: 0, critical: 1 },
  ].entries()) {
    const failed = await act(session, 'REPORT', values);
    assert.equal(failed.phase, 'REINSPECT');
    assert.equal(failed.state.input.inspection, index + 1);
    assert.equal(failed.log.at(-1).inspection, index + 1);
    assert.equal(step(failed, 'quality').handoff, null);
    await disallow(session, 'RELEASE');
    await disallow(session, 'RECEIPT', full);
  }
  const passed = await act(session, 'REPORT', pass);
  assert.equal(passed.phase, 'QUALITY');
  assert.equal(step(passed, 'quality').handoff.lot, 'LT-12-B / R4');
  assert.equal(step(passed, 'quality').handoff.inspected, 80);
});

test('the same revision cannot be used twice, including while a report is in flight', async () => {
  const session = await open(documents());
  const initial = session.snapshot();
  const review = await act(session, 'CONFIRM_PRICE');
  await assert.rejects(session.act('REPORT', initial.revision, pass));
  assert.deepEqual(session.snapshot(), review);
  const results = await Promise.allSettled([
    session.act('REPORT', review.revision, pass),
    session.act('REPORT', review.revision, { major: 80, critical: 0 }),
  ]);
  assert.deepEqual(results.map(result => result.status), ['fulfilled', 'rejected']);
  assert.equal(session.snapshot().phase, 'QUALITY');
  assert.equal(session.snapshot().revision, review.revision + 1);
  assert.equal(session.snapshot().log.filter(row => row.action === 'REPORT').length, 1);
});

test('only explicit receipts after both approvals close a case, even with complete packing lists', async () => {
  const rows = documents();
  const session = await open(rows);
  rows[0].unitCents = 1;
  const copy = session.snapshot();
  copy.state.steps.length = 0;
  copy.log.push({ action: 'RELEASE' });
  assert.equal(session.snapshot().check.unitCents, 875);
  await disallow(session, 'RECEIPT', full);
  await disallow(session, 'REPORT', pass);
  await act(session, 'CONFIRM_PRICE');
  await disallow(session, 'RELEASE');
  const reviewed = await act(session, 'REPORT', { major: 1, critical: 0 });
  assert.equal(reviewed.state.input.inspection, 1);
  await disallow(session, 'RECEIPT', full);
  const released = await act(session, 'RELEASE');
  assert.equal(released.phase, 'RECEIVE');
  assert.equal(released.state.input.receivedA, undefined);
  assert.equal(step(released, 'logistics').status, 'WAITING');
  assert.equal(released.log.some(row => row.action === 'RECEIPT'), false);
  await disallow(session, 'RELEASE');
  await disallow(session, 'MAKEUP', { quantity: 1 });
  const closed = await act(session, 'RECEIPT', full);
  assert.equal(closed.phase, 'CLOSED');
  assert.equal(closed.state.status, 'COMPLETE');
  assert.equal(step(closed, 'logistics').handoff.received, 1200);
  assert.deepEqual(closed.log.map(row => row.action), ['CHECK', 'CONFIRM_PRICE', 'REPORT', 'RELEASE', 'RECEIPT']);
  assert.deepEqual(closed.state.events.filter(row => row.event === 'APPROVE').map(row => row.role), ['pricing', 'quality']);
  await disallow(session, 'RECEIPT', full);
});

test('receipt retries do not increase inventory and one exact makeup closes a shortage', async () => {
  const session = await open(documents());
  await act(session, 'CONFIRM_PRICE');
  for (const values of [{ major: -1, critical: 0 }, { major: 79, critical: 2 }, { major: 1.5, critical: 0 },
    { major: 1 }, { major: '1', critical: 0 }, { major: 0, critical: NaN }]) await disallow(session, 'REPORT', values);
  await act(session, 'REPORT', pass);
  await act(session, 'RELEASE');
  for (const values of [{ a: 0, b: 500 }, { a: 701, b: 500 }, { a: 700, b: 499 }, { a: 700, b: '500' },
    { a: 689.5, b: 500 }, { a: 700 }]) await disallow(session, 'RECEIPT', values);
  const short = await act(session, 'RECEIPT', { a: 680, b: 500 });
  assert.equal(short.phase, 'SHORT');
  const ledger = step(short, 'logistics').handoff;
  assert.equal(ledger.received, 1180);
  assert.equal(ledger.open, 20);
  assert.equal(ledger.entries, 2);
  assert.deepEqual(ledger.log.map(row => row.result), ['posted', 'posted', 'retry']);
  await disallow(session, 'RECEIPT', full);
  for (const quantity of [-1, 0, 19, 21, '20', 19.5]) await disallow(session, 'MAKEUP', { quantity });
  const closed = await act(session, 'MAKEUP', { quantity: 20 });
  assert.equal(closed.phase, 'CLOSED');
  const final = step(closed, 'logistics').handoff;
  assert.equal(final.open, 0);
  assert.equal(final.received, 1200);
  assert.equal(final.entries, 3);
  assert.equal(final.log.at(-1).entry.id, 'GR-03');
  await disallow(session, 'MAKEUP', { quantity: 20 });
});

test('a dissenting, unknown or failed advisor cannot advance a case', async () => {
  for (const advisor of [() => 'SEPARATE_OPTION', () => 'AUTO_APPROVE', () => { throw Error('offline'); }]) {
    const session = await open(documents(), { advisor });
    const stopped = session.snapshot();
    assert.equal(stopped.phase, 'DISAGREE');
    assert.equal(step(stopped, 'sales').handoff, null);
    assert.equal(step(stopped, 'sales').draft, '');
    await disallow(session, 'CONFIRM_PRICE');
    await disallow(session, 'RELEASE');
  }
});

test('an advisor suggesting release cannot override a failed critical-defect check', async () => {
  const choices = { sales: 'OPEN_RFQ', sourcing: 'Q-1048', pricing: 'REVIEW_PRICE', quality: 'REVIEW_LOT' };
  const session = await open(documents(), { advisor: packet => choices[packet.role] });
  await act(session, 'CONFIRM_PRICE');
  const stopped = await act(session, 'REPORT', { major: 0, critical: 1 });
  assert.equal(stopped.phase, 'DISAGREE');
  assert.equal(step(stopped, 'quality').expected, 'REINSPECT');
  assert.equal(step(stopped, 'quality').handoff, null);
  await disallow(session, 'RELEASE');
  await disallow(session, 'RECEIPT', full);
});

test('replayed disagreement stops the matching packet without affecting a different deadline', async () => {
  const baseline = (await open(documents())).snapshot();
  const packet = step(baseline, 'sales').packet;
  const recording = [{ packet, choice: 'SEPARATE_OPTION' }];
  const replay = await open(documents(), { recording });
  assert.equal(replay.snapshot().phase, 'DISAGREE');
  assert.equal(step(replay.snapshot(), 'sales').source, 'replay');
  await disallow(replay, 'CONFIRM_PRICE');
  const changed = (await open(documents(), { days: 44, recording })).snapshot();
  assert.equal(changed.phase, 'PRICE');
  assert.equal(step(changed, 'sales').source, 'rules');
});

test('return and retry reopen the same review and require a new human action', async () => {
  const session = await open(documents());
  for (const [phase, approval] of [['PRICE', 'CONFIRM_PRICE'], ['QUALITY', 'RELEASE']]) {
    const old = session.snapshot();
    assert.equal(old.phase, phase);
    const returned = await act(session, 'RETURN');
    assert.equal(returned.phase, 'RETURNED');
    assert.equal(step(returned, old.state.active).handoff, null);
    await disallow(session, approval);
    const next = await act(session, 'RETRY');
    assert.equal(next.phase, phase);
    assert.equal(next.state.status, 'REVIEW');
    assert.equal(next.state.active, old.state.active);
    await assert.rejects(session.act(approval, old.revision));
    await act(session, approval);
    if (phase === 'PRICE') await act(session, 'REPORT', pass);
  }
  assert.equal(session.snapshot().phase, 'RECEIVE');
});

test('local guidance resolves references and bilingual queries without invented citations', () => {
  for (const [query, id] of [
    ['SPEC-B', 'SPEC-B'], ['packing receipt', 'PACK-01'], ['採購單', 'DOC-01'],
    ['單價', 'PRICE-01'], ['抽驗', 'QC-01'], ['margin', 'MARGIN-01'],
    ['warehouse deadline', 'LOG-13'], ['貨款總額', 'MATH-02'],
  ]) {
    const hits = lookup(query);
    assert.ok(hits.some(hit => hit.id === id && hit.text), query);
    assert.equal(hits.length, new Set(hits.map(hit => hit.id)).size);
  }
  assert.deepEqual(lookup('   '), []);
  assert.deepEqual(lookup('warranty'), []);
});

test('exact evidence IDs never mix revisions and checklist queries stay within LT-12 Rev B', () => {
  for (const id of ['SPEC-A', 'SPEC-B', 'PRICE-01', 'QC-01', 'DOC-01', 'PACK-01', 'MARGIN-01']) {
    assert.deepEqual(lookup(' ' + id.toLowerCase() + ' ').map(hit => hit.id), [id]);
  }
  for (const query of ['LT-99 price', 'LT-99 packing', 'LT-99 inspection', 'lt99 margin',
    'LT-99 Rev B inspection', 'LT-12 Rev A inspection', 'LT-12 A 版 抽驗', 'LT-12 版本 C 單價']) {
    assert.deepEqual(lookup(query), [], query);
  }
  for (const query of ['LT-12 Rev B inspection', 'LT-12 B 版 抽驗']) {
    assert.ok(lookup(query).some(hit => hit.id === 'QC-01'), query);
  }
});
