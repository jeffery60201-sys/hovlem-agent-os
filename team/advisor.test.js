// SPDX-License-Identifier: MIT
'use strict';

const {test} = require('node:test');
const assert = require('node:assert/strict');
const {createAdvisor} = require('./advisor.js');

const cases = [
  ['sales', {conditional:true}, 'ASK', /future test/],
  ['sourcing', {arrivalDays:48, deadline:45}, 'LATE', /warehouse arrival/],
  ['pricing', {marginBps:1400, targetBps:2000}, 'REPRICE', /gross margin/],
  ['quality', {majorDefects:2, allowed:1}, 'HOLD', /defect limits/],
  ['logistics', {ordered:1200, received:1188}, 'FOLLOW_UP', /receipt ID/]
];

function packet([role, observations, id] = cases[0]) {
  return {
    role, observations, goal:'Recommend one next step',
    choices:[{id, label:'Suggested step'}, {id:'ESCALATE', label:'Human review'}]
  };
}

for (const row of cases) {
  const [role, , id, rule] = row;
  test('routes a scoped ' + role + ' decision through the injected planner', async () => {
    const input = packet(row);
    const advise = createAdvisor(async (prompt, data, keys) => {
      assert.match(prompt, rule);
      assert.match(prompt, /exactly one/);
      assert.deepEqual(data, input);
      assert.deepEqual(keys, [id, 'ESCALATE']);
      return [id];
    });
    assert.equal(await advise({...input, unrelated:'keep outside the prompt'}), id);
  });
}

test('human escalation is a valid recommendation', async () => {
  assert.equal(await createAdvisor(async () => ['ESCALATE'])(packet()), 'ESCALATE');
});

test('unlisted, malformed, missing or multiple answers cannot authorize a step', async () => {
  for (const value of [undefined, null, {}, 'ASK', [], [1], ['APPROVE'], ['ASK','ESCALATE'], ['ASK','ASK']]) {
    await assert.rejects(createAdvisor(async () => value)(packet()), /one listed/);
  }
  await assert.rejects(createAdvisor(async (_prompt,_data,keys) => {
    keys.push('APPROVE');
    return ['APPROVE'];
  })(packet()), /one listed/);
});

test('invalid role and malformed choices are rejected before invoking the model', async () => {
  let calls = 0;
  const advise = createAdvisor(async () => {calls++; return ['ESCALATE'];});
  const [first,last] = packet().choices;
  for (const patch of [
    {role:'dispatch'}, {role:'constructor'}, {observations:null}, {goal:''},
    {choices:[first]}, {choices:[first,first,last]}, {choices:[null,last]},
    {choices:[{id:'',label:'Missing ID'},last]}
  ]) await assert.rejects(advise({...packet(), ...patch}));
  assert.equal(calls,0);
});

test('planner errors propagate without silently inventing a recommendation', async () => {
  const advise = createAdvisor(async () => { throw Error('Local inference failed'); });
  await assert.rejects(advise(packet()), /Local inference failed/);
});

test('the default adapter rejects a missing model before making a request', async t => {
  const previous = process.env.HOVLEM_OLLAMA_MODEL;
  delete process.env.HOVLEM_OLLAMA_MODEL;
  t.after(() => {
    if (previous === undefined) delete process.env.HOVLEM_OLLAMA_MODEL;
    else process.env.HOVLEM_OLLAMA_MODEL = previous;
  });
  await assert.rejects(createAdvisor()(packet()), /Configure a locally installed model/);
});
