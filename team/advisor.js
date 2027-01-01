// SPDX-License-Identifier: MIT
'use strict';

const roles = new Map([
  ['sales', 'Distinguish a confirmed change from an option, a condition or missing approval. Never treat a future test as passed.'],
  ['sourcing', 'Compare eligible quotes for the requested revision and quantity. Check warehouse arrival rather than production time alone. Prefer the lowest eligible cost.'],
  ['pricing', 'Check gross margin against the required minimum using revenue as denominator. Flag any shortfall or missing cost. Do not expose internal costs to a buyer.'],
  ['quality', 'Check the inspection evidence against the supplied defect limits. A passing inspection may go to human review only. Hold any nonconforming lot.'],
  ['logistics', 'Reconcile each receipt ID once. A changed payload under the same ID is a conflict. Distinguish open units from accepted receipts and never close a short order.']
]);

// The existing adapter checks the local model and returns an ordered list of IDs.
function defaultPlanner(...args) {
  return require('../workbench/assist/model.js').plan(...args);
}

const validText = value => typeof value === 'string' && value.trim().length > 0;

function createAdvisor(plan = defaultPlanner) {
  if (typeof plan !== 'function') throw Error('Invalid planner');
  return async function advise({role, goal, observations, choices} = {}) {
    if (!roles.has(role)) throw Error('Unsupported role');
    if (!validText(goal) || !observations || typeof observations !== 'object' ||
        !Array.isArray(choices)) throw Error('Invalid decision packet');
    const allowed = new Set();
    const options = choices.map(choice => {
      const {id, label} = choice || {};
      if (!validText(id) || id.trim() !== id || !validText(label) || allowed.has(id)) {
        throw Error('Invalid or duplicate choice');
      }
      allowed.add(id);
      return {id, label};
    });
    if (!allowed.has('ESCALATE')) throw Error('Missing escalation choice');
    const instruction = [
      'Advise the ' + role + ' team on this fictional trade case.',
      roles.get(role),
      'Return exactly one listed ID in order. Use ESCALATE for a human decision if the evidence is ambiguous, conflicting or insufficient.',
      'Recommend only. You cannot give approvals, change orders or authorize shipments.'
    ].join(' ');
    const answer = await plan(instruction, {role, goal, observations, choices:options}, [...allowed]);
    if (!Array.isArray(answer) || answer.length !== 1 || !allowed.has(answer[0])) {
      throw Error('Expected one listed recommendation');
    }
    return answer[0];
  };
}

module.exports = {createAdvisor};
