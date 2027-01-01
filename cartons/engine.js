// SPDX-License-Identifier: MIT
// Public LT-12 illustration. This module never reads mail or executes orders.
(function(root, build) {
  'use strict';
  const api = build();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CartonRules = api;
})(globalThis, function() {
  'use strict';
  // Each threshold applies to every unit in this release. All money is USD cents.
  const suppliers = Object.freeze([
    {id:'A', pack:24, moq:480, base:560, threshold:3000, volume:480, arrival:44},
    {id:'B', pack:20, moq:500, base:585, threshold:1200, volume:520, arrival:41}
  ].map(s => Object.freeze(s)));

  function evaluate({qty, days}) {
    if (qty !== null && (!Number.isInteger(qty) || qty < 1 || qty > 5000))
      throw new RangeError('Use an integer quantity from 1 to 5000, or null for an unresolved release.');
    if (!Number.isInteger(days) || days < 1 || days > 90)
      throw new RangeError('Use a deadline from day 1 to day 90.');
    const rows = suppliers.map(s => {
      const reasons = [];
      if (qty === null) reasons.push('QUANTITY');
      else {
        if (qty < s.moq) reasons.push('MOQ');
        if (qty % s.pack !== 0) reasons.push('CARTON');
        if (days < s.arrival) reasons.push('DEADLINE');
      }
      const eligible = reasons.length === 0;
      const unitCents = qty === null || qty < s.moq ? null :
        qty >= s.threshold ? s.volume : s.base;
      // The next full-carton quantity is for a buyer question only. Never price it as ordered.
      const nextQty = qty === null ? null : Math.ceil(Math.max(qty,s.moq)/s.pack)*s.pack;
      return {...s, eligible, unitCents, nextQty, reasons,
        cartons:eligible ? qty/s.pack : null,
        totalCents:eligible ? qty*unitCents : null};
    });
    const best = rows.filter(row => row.eligible).sort((a,b) => a.totalCents-b.totalCents)[0];
    return {qty, days, rows, choice:best?.id ?? 'HOLD', totalCents:best?.totalCents ?? null};
  }

  // Compare a proposal against the verified release, never against its own proposed quantity.
  function check(request, proposal) {
    const expected = evaluate(request);
    const mismatches = ['qty','choice','totalCents'].filter(key =>
      !proposal || !Object.hasOwn(proposal,key) || proposal[key] !== expected[key]);
    return {match:mismatches.length === 0, mismatches, expected};
  }

  function buyerNote(request) {
    const {choice,qty,days,rows} = evaluate(request);
    const units = n => n.toLocaleString('en-US');
    if (qty === null)
      return 'Could you confirm the approved release quantity for the LT-12 Rev B lanterns? We’ll keep the quote on hold until we have the confirmed quantity.';
    if (choice !== 'HOLD')
      return 'Thanks for confirming '+units(qty)+' LT-12 Rev B lanterns. We can pack that quantity in full cartons. We’ll reconfirm pricing and the warehouse arrival date before accepting the order.';
    if (rows.some(r => r.reasons.length === 1 && r.reasons[0] === 'DEADLINE'))
      return 'We’re checking the schedule for '+units(qty)+' LT-12 Rev B lanterns. We can’t confirm warehouse arrival by day '+days+'. Is there any flexibility on timing?';
    const next = rows.filter(r => r.arrival <= days && r.nextQty > qty && r.nextQty <= 5000)
      .sort((a,b) => a.nextQty-b.nextQty)[0];
    if (next)
      return 'The requested '+units(qty)+' LT-12 Rev B lanterns don’t fit the available full-carton options. Would you consider '+units(next.nextQty)+' units? We’ll keep the original request on hold pending your confirmation.';
    return 'We can’t confirm '+units(qty)+' LT-12 Rev B lanterns in full cartons within '+days+' days. Could you confirm whether the quantity or arrival window is flexible?';
  }

  return Object.freeze({suppliers, evaluate, check, buyerNote});
});
