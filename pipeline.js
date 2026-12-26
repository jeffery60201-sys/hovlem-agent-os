// SPDX-License-Identifier: MIT
// Business development records, follow-up dates and buyer-facing draft text.
(function () {
  'use strict';
  const commonJS = typeof module !== 'undefined' && module.exports;
  const engine = commonJS ? require('./engine.js') : globalThis.QuoteEngine;
  const stages = Object.freeze([
    'lead', 'contacted', 'qualified', 'rfq', 'quoted', 'negotiating', 'won', 'lost'
  ]);
  const channels = ['email', 'linkedin', 'whatsapp', 'instagram', 'other'];
  const priority = ['overdue', 'today', 'unset', 'later', 'closed'];

  function today() {
    const now = new Date();
    const two = n => String(n).padStart(2, '0');
    return now.getFullYear() + '-' + two(now.getMonth() + 1) + '-' + two(now.getDate());
  }

  function calendar(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(value) ||
        value.startsWith('0000') || !Number.isFinite(Date.parse(value)) ||
        new Date(value).toISOString().slice(0, 10) !== value) {
      throw new Error('Use a valid date in YYYY-MM-DD format.');
    }
    return value;
  }

  function shift(date, delta) {
    // A calendar day has no time of day. Use UTC arithmetic to avoid DST changes.
    const day = new Date(calendar(date));
    if (!Number.isSafeInteger(delta)) throw new Error('Expected a whole number of days.');
    day.setUTCDate(day.getUTCDate() + delta);
    if (!(day.getUTCFullYear() >= 1 && day.getUTCFullYear() <= 9999)) {
      throw new Error('Date is outside the supported range.');
    }
    return day.toISOString().slice(0, 10);
  }

  function closed(stage) {
    return stage === 'won' || stage === 'lost';
  }

  function due(deal, day = today()) {
    if (closed(deal.stage)) return 'closed';
    if (!deal.date) return 'unset';
    if (deal.date === day) return 'today';
    return deal.date < day ? 'overdue' : 'later';
  }

  function queue(deals, day = today()) {
    return [...deals].sort((a, b) => {
      const rank = priority.indexOf(due(a, day)) - priority.indexOf(due(b, day));
      return rank || (a.date || '').localeCompare(b.date || '');
    });
  }

  function record(input) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      throw new Error('Expected a record.');
    }
    return input;
  }

  function field(value = '', name, max, required = false, multiline = false) {
    if (typeof value !== 'string') throw new Error(name + ' must be text.');
    const text = multiline ? value.replace(/\r\n?/g, '\n') : value;
    const check = multiline ? text.replace(/\n/g, '') : text;
    if (/[\p{Cc}\p{Bidi_Control}\u2028\u2029]/u.test(check) ||
        text.length > max || (required && !text.trim())) {
      throw new Error('Check ' + name + ' (maximum ' + max + ' characters).');
    }
    return text.trim();
  }

  function option(value, allowed, name) {
    if (!allowed.includes(value)) throw new Error('Unknown ' + name + '.');
    return value;
  }

  function linkedProject(project) {
    if (project === null) return null;
    engine.analyze(project);
    // Keep the input schema only, even if a backup includes extra nested fields.
    return {
      title: project.title.trim(), quantity: project.quantity, deadline: project.deadline,
      quotes: project.quotes.map(({ id, name, price, moq, freight, setup, lead, transit }) =>
        ({ id, name: name.trim(), price, moq, freight, setup, lead, transit }))
    };
  }

  function normalize(input) {
    const { id, company, contact, channel = 'email', address, market, product, need,
      stage = 'lead', next, date = '', amount = null, notes, history = [], project = null } = record(input);
    if (typeof id !== 'string' || !/^[A-Za-z0-9_-]{1,80}$/.test(id)) {
      throw new Error('Use a deal ID of 1–80 letters, digits, hyphens or underscores.');
    }
    if (amount !== null && (!Number.isFinite(amount) || amount < 0 || amount > 1e12 ||
        !/^\d+(\.\d{1,2})?$/.test(String(amount)))) {
      throw new Error('Enter an amount between 0 and 1 trillion USD with up to two decimals.');
    }
    if (!Array.isArray(history)) throw new Error('History must be an array.');
    return {
      id, company: field(company, 'company', 100, true),
      contact: field(contact, 'contact', 100),
      channel: option(channel, channels, 'channel'),
      address: field(address, 'address', 200),
      market: field(market, 'market', 100),
      product: field(product, 'product', 80),
      need: field(need, 'buyer requirements', 500, false, true),
      stage: option(stage, stages, 'stage'),
      next: field(next, 'next action', 180),
      date: date === '' ? '' : calendar(date),
      amount, notes: field(notes, 'notes', 2000, false, true),
      history: Array.from(history, item => {
        const entry = record(item);
        return {
          date: calendar(entry.date), stage: option(entry.stage, stages, 'history stage'),
          text: field(entry.text, 'history entry', 500, true, true)
        };
      }),
      project: linkedProject(project)
    };
  }

  function snapshot(deals) {
    if (!Array.isArray(deals) || deals.length > 1000) {
      throw new Error('Supply a list of up to 1,000 deals.');
    }
    const seen = new Set();
    const clean = Array.from(deals, item => {
      const deal = normalize(item);
      if (seen.has(deal.id)) throw new Error('Deal IDs must be unique.');
      seen.add(deal.id);
      return deal;
    });
    return { version: 1, deals: clean };
  }

  function restore(data) {
    if (record(data).version !== 1) throw new Error('Unsupported pipeline backup version.');
    return snapshot(data.deals).deals;
  }

  function draft(deal) {
    const { company, product, contact, stage, channel } = normalize(deal);
    if (closed(stage)) return '';
    // Buyer-facing text has an explicit allowlist. Never interpolate internal fields.
    const item = product || 'your next order';
    const greeting = 'Hi ' + (contact || company + ' team') + ',';
    const messages = {
      lead: [
        'A sourcing checklist for ' + company,
        'A lower unit price can still mean buying more stock than you need.',
        'Would a one-page checklist for comparing minimum orders, freight and delivery dates for ' + item + ' help?'
      ],
      contacted: [
        'Checking in on ' + item,
        'One detail worth checking is whether freight covers the actual order quantity.',
        'Would you like a one-page checklist for comparing offers for ' + item + ', or should I close the loop?'
      ],
      qualified: [
        'Planning for ' + item,
        'I’d like to focus the comparison on the options that fit your buying window.',
        'For ' + item + ', what quantity and arrival date should I work with?'
      ],
      rfq: [
        'Specifications for ' + item,
        'To compare like-for-like offers, it helps to pin down the delivery terms and packaging.',
        'Could you confirm the destination, preferred trade term and packaging requirements for ' + item + '?'
      ],
      quoted: [
        'Reviewing options for ' + item,
        'I can break down which changes would affect the order total and delivery window.',
        'For ' + item + ', would you prefer a smaller first order or an earlier delivery?'
      ],
      negotiating: [
        'Next steps for ' + item,
        'I can check which adjustments are feasible before we agree on terms.',
        'For ' + item + ', which point still needs work — quantity, timing or payment terms?'
      ]
    };
    const [subject, context, question] = messages[stage];
    if (channel !== 'email') return greeting + ' ' + question;
    return ['Subject: ' + subject, greeting, context + ' ' + question, 'Best,\n[Your name]'].join('\n\n');
  }

  const api = Object.freeze({ stages, today, shift, closed, due, queue, normalize, snapshot, restore, draft });
  if (commonJS) module.exports = api;
  else globalThis.Pipeline = api;
})();
