// SPDX-License-Identifier: MIT
// A self-contained scenario, separate from the live BD workspace.
(function () {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const engine = node ? require('../engine.js') : globalThis.QuoteEngine;
  const offers = [
    { id: 'q1', name: 'Cedar Works', cents: 480, moq: 1000, freight: 540, setup: 120, lead: 22, transit: 15 },
    { id: 'q2', name: 'Pine Studio', cents: 455, moq: 1500, freight: 470, setup: 80, lead: 18, transit: 16 },
    { id: 'q3', name: 'Moss Supply', cents: 435, moq: 1000, freight: 510, setup: 190, lead: 34, transit: 16 }
  ];
  // A quote belongs to a particular revision, independently for each supplier.
  const phases = {
    original: { spec: 'A', revisions: ['A','A','A'] },
    change:   { spec: 'B', revisions: ['A','A','A'] },
    partial:  { spec: 'B', revisions: ['B','A','A'] },
    updated:  { spec: 'B', revisions: ['B','B','B'] }
  };

  function evaluate(phase, deadline) {
    if (!Object.hasOwn(phases, phase)) throw new Error('Unknown phase');
    const { spec, revisions } = phases[phase];
    // Each fictional revised offer has the same $0.20 increase for this exercise.
    const quotes = offers.map(({ cents, ...q }, i) => ({
      ...q, revision: revisions[i], price: (cents + (revisions[i] === 'B' ? 20 : 0)) / 100
    }));
    const project = { title: 'LED lantern', quantity: 1200, deadline, quotes };
    const result = engine.analyze(project);
    const rows = quotes.map((q,i) => ({
      ...q, ...result.rows[i], days: q.lead + q.transit,
      current: spec === q.revision,
      eligible: spec === q.revision && result.rows[i].eligible
    }));
    const valid = quotes.filter(q => q.revision === spec);
    // Keep old costs visible for reference, but rank current offers only.
    const bestId = valid.length ? engine.analyze({ ...project, quotes: valid }).bestId : null;
    const best = rows.find(r => r.eligible && r.id === bestId) || null;
    const decision = !valid.length ? 'requote' : best ? 'review' : 'reschedule';
    return { phase, spec, deadline, rows, best, decision, count: valid.length };
  }

  function start(phase = 'original', deadline = 45) {
    return { ...evaluate(phase, deadline), reviewed: false };
  }

  function step(state, event) {
    if (event.type === 'phase' || event.type === 'deadline') {
      const next = event.type === 'phase' ? start(event.value, state.deadline) : start(state.phase, event.value);
      return { ...next, cleared: state.reviewed };
    }
    if (event.type === 'reset') return start();
    if (event.type !== 'review') throw new Error('Unknown action');
    const next = start(state.phase, state.deadline);
    if (!next.best) throw new Error('No comparable, on-time offer to review');
    return { ...next, reviewed: true };
  }

  function note(s) {
    if (s.count < s.rows.length) return 'Could you requote 1,200 LED lanterns with two LEDs per unit (Rev B)? Please itemize the cost of the second LED, confirm any changes to the power supply and sample lead time, and let us know whether you can deliver within ' + s.deadline + ' days. Please include your minimum order, setup fees and freight.';
    if (s.decision === 'reschedule') return 'Can you meet a ' + s.deadline + '-day delivery window for 1,200 Rev ' + s.spec + ' lanterns? Please confirm your earliest arrival date and any additional charges before we proceed.';
    return 'Please confirm pricing for ' + s.best.units.toLocaleString('en-US') + ' Rev ' + s.spec + ' lanterns, including setup and freight. Can you confirm arrival within ' + s.deadline + ' days in writing? This is a request for confirmation only.';
  }

  const api = Object.freeze({ start, step, note });
  if (node) module.exports = api;
  else globalThis.RevisionCase = api;
})();
