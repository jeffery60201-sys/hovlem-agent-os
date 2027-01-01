// SPDX-License-Identifier: MIT
'use strict'

const SplitReceipts = (() => {
  const plan = Object.freeze({ A: 700, B: 500 })
  const total = plan.A + plan.B

  // Each ledger represents one PO line. Count accepted receipt IDs only.
  function create() {
    const posted = new Map()
    let pending = null

    function snapshot() {
      const received = { A: 0, B: 0 }
      for (const entry of posted.values()) received[entry.batch] += entry.qty
      const count = received.A + received.B
      return {
        total, received: count, open: total - count, entries: posted.size,
        pending: pending && { ...pending },
        lines: Object.keys(plan).map(batch => ({
          batch, planned: plan[batch], received: received[batch],
          open: plan[batch] - received[batch]
        }))
      }
    }

    function receive({ id, batch, qty }) {
      if (pending) return 'pending'
      if (typeof id !== 'string' || !/^[A-Z0-9-]{1,24}$/.test(id) ||
          typeof batch !== 'string' || !Object.hasOwn(plan, batch) ||
          !Number.isSafeInteger(qty) || qty < 1) return 'invalid'

      // Check replays before remaining capacity, including on closed orders.
      const previous = posted.get(id)
      if (previous) {
        if (previous.batch === batch && previous.qty === qty) return 'retry'
        pending = { id, batch, qty, reason: 'conflict' }
        return 'conflict'
      }
      const line = snapshot().lines.find(row => row.batch === batch)
      if (qty > line.open) {
        pending = { id, batch, qty, reason: 'over' }
        return 'over'
      }
      posted.set(id, { batch, qty })
      return 'posted'
    }
    // Dismiss only the unposted trial. Never add the disputed quantity.
    function dismiss() {
      const held = pending
      pending = null
      return held
    }
    return { receive, snapshot, dismiss }
  }

  function draft(state, time) {
    if (!state.received || state.pending) return ''
    const count = state.received.toLocaleString('en-US')
    const target = state.total.toLocaleString('en-US')
    const start = 'Subject: LT-12 | '
    if (!state.open) {
      return start + 'Receipt complete\n\nHi Alex,\n\nWe’ve received all ' + target +
        ' LT-12 lanterns. There are no units outstanding.\n\nBest,\nJerry'
    }
    const next = typeof time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(time)
    const hr = next ? Number(time.slice(0, 2)) : 0
    const clock = (hr % 12 || 12) + (next ? time.slice(2) : '') + (hr >= 12 ? ' PM' : ' AM')
    const update = next
      ? 'I’ll send a status update by ' + clock + ' ET on the next business day.'
      : 'I’ll follow up when I have more information.'
    const gaps = state.lines.filter(row => row.open > 0).map(row => {
      if (!row.received) return 'The ' + row.planned + ' units planned for batch ' + row.batch +
        ' haven’t arrived yet and aren’t counted as a shortage.'
      return 'Batch ' + row.batch + ' arrived ' + row.open + (row.open === 1 ? ' unit' : ' units') +
        ' short (' + row.received + ' of ' + row.planned + ' received).'
    }).join(' ')
    return start + state.open + (state.open === 1 ? ' unit' : ' units') +
      ' outstanding\n\nHi Alex,\n\nWe’ve received ' + count + ' of the ' + target +
      ' LT-12 lanterns. ' + gaps + '\n\nWe don’t have a confirmed delivery date for the balance yet. ' +
      update + '\n\nBest,\nJerry'
  }

  return { create, draft }
})()

if (typeof module !== 'undefined') module.exports = SplitReceipts
