// SPDX-License-Identifier: MIT
'use strict';

const {test} = require('node:test');
const assert = require('node:assert/strict');
const {create, sample} = require('./engine.js');

const roles = ['sales', 'sourcing', 'pricing', 'quality', 'logistics'];
const order = (changes = {}) => create({input: {...sample(), ...changes}});

function stateAt(state, status, role) {
  assert.equal(state.status, status);
  assert.deepEqual(state.steps.map(step => step.role), roles);
  const index = role ? roles.indexOf(role) : roles.length;
  if (status === 'REVIEW' || status === 'HOLD') assert.equal(state.active, role);
  const expected = roles.map((_, i) => {
    if (i < index) return 'DONE';
    if (i === index && status !== 'READY') return status;
    return 'WAITING';
  });
  assert.deepEqual(state.steps.map(step => step.status), expected);
}

async function releasePricing(workflow) {
  const pending = await workflow.advance();
  stateAt(pending, 'REVIEW', 'pricing');
  assert.equal(workflow.approve('pricing', pending.version).status, 'READY');
}

async function finish(workflow) {
  await releasePricing(workflow);
  const checked = await workflow.advance();
  stateAt(checked, 'REVIEW', 'quality');
  assert.equal(workflow.approve('quality', checked.version).status, 'READY');
  stateAt(await workflow.advance(), 'COMPLETE');
}

test('a confirmed order crosses pricing and quality review in sequence', async () => {
  const w = order();
  stateAt(w.snapshot(), 'READY', 'sales');
  await finish(w);
});

test('conditional changes and optional prices stop before sourcing', async () => {
  for (const intent of ['conditional', 'option']) {
    const w = order({intent});
    stateAt(await w.advance(), 'HOLD', 'sales');
  }
});

test('a 40-day warehouse deadline stops sourcing before pricing', async () => {
  const w = order({warehouseDays: 40});
  stateAt(await w.advance(), 'HOLD', 'sourcing');
});

test('a below-floor selling price blocks any downstream work', async () => {
  const w = order({sellCents: 700});
  stateAt(await w.advance(), 'HOLD', 'pricing');
});

test('excess major defects or a single critical defect prevent logistics', async () => {
  for (const issues of [{major: 3}, {critical: 1}]) {
    const w = order(issues);
    await releasePricing(w);
    stateAt(await w.advance(), 'HOLD', 'quality');
  }
});

test('out-of-order approval or rejection cannot skip the open pricing gate', async () => {
  const w = order();
  const pending = await w.advance();
  assert.throws(() => w.approve('quality', pending.version));
  assert.throws(() => w.reject('quality', pending.version, 'Wrong review stage'));
  stateAt(w.snapshot(), 'REVIEW', 'pricing');
});

test('old decisions cannot authorize or reject a newly calculated price', async () => {
  const w = order();
  const original = await w.advance();
  stateAt(original, 'REVIEW', 'pricing');
  w.patch({warehouseDays: 50});
  const revised = await w.advance();
  stateAt(revised, 'REVIEW', 'pricing');
  assert.notEqual(revised.version, original.version);
  assert.throws(() => w.approve('pricing', original.version));
  assert.throws(() => w.reject('pricing', original.version, 'Stale offer'));
  stateAt(w.snapshot(), 'REVIEW', 'pricing');
  assert.equal(w.approve('pricing', revised.version).status, 'READY');
});

test('changing only the inspection invalidates quality and logistics after completion', async () => {
  const w = order();
  await finish(w);
  stateAt(w.patch({critical: 1}), 'READY', 'quality');
  stateAt(await w.advance(), 'HOLD', 'quality');
});

test('a price change invalidates pricing and both later stages, including approvals', async () => {
  const w = order();
  await finish(w);
  stateAt(w.patch({sellCents: 700}), 'READY', 'pricing');
  stateAt(await w.advance(), 'HOLD', 'pricing');
  w.patch({sellCents: 875});
  await finish(w);
});

test('mutating returned snapshots cannot alter order data, workflow steps or history', async () => {
  const w = order();
  await w.advance();
  const before = structuredClone(w.snapshot());
  const view = w.snapshot();
  // Frozen objects and defensive copies both satisfy this contract.
  Reflect.set(view.input, 'sellCents', 1);
  Reflect.set(view.steps[0], 'status', 'WAITING');
  Reflect.set(view.events, 'length', 0);
  Reflect.set(view, 'version', -1);
  assert.deepEqual(w.snapshot(), before);
});
