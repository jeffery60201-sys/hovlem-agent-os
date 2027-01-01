// SPDX-License-Identifier: MIT
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { blank, demoData, parseBackup, validate, score, ordered, snapshot } = require('./vendors.js')

test('empty evidence has no score, missing rates are excluded', () => {
  assert.equal(score([], blank().weights).value, null)
  const events = [{ kind: 'inspection', inspected: 20, defective: 1 }]
  assert.equal(score(events, [1, 1, 1, 1]).value, 95)
  assert.equal(score(events, [1, 0, 1, 1]).value, null)
  events.push({ kind: 'inspection', inspected: 80, defective: 4 })
  events.push({ kind: 'complaint' })
  assert.equal(score(events, [1, 3, 1, 0]).value, 71.25)
})
test('all four rates are auditable and backup round-trips', () => {
  const data = parseBackup(JSON.stringify(demoData()))
  assert.deepEqual(data, demoData())
  const log = data.suppliers[0].log
  const result = score(log, data.weights)
  assert.deepEqual(result.rates, [[1, 2], [196, 200], [1, 1], [3, 4]])
  assert.equal(result.value, 80.75)
  const quotes = log.filter(e => e.kind === 'quote')
  assert.deepEqual(ordered(quotes).map(r => r.event.price), [3.8, 4.1])
  quotes.push({ ...quotes[1], price: 2 })
  assert.equal(ordered(quotes)[0].event.price, 2)
})
test('reject unknown data, invalid dates and impossible counters', () => {
  const rejects = [
    (v, d) => { d.weights.fill(0) }, (v, d) => { d.weights[1] = '2' },
    (v, d) => { d.schema = 'v2' }, (v, d) => { d.suppliers.push(v) },
    v => { v.log[0].price = -1 }, v => { v.log[0].currency = 'US' },
    v => { v.log[0].date = '2025-02-29' }, v => { v.log[0].sku = 'unknown' },
    v => { v.log[0].note = 'forbidden' }, v => { v.log[2].passed = 5 },
    v => { v.log[5].defective = 201 }, v => { v.log[5].inspected = 0 },
    v => { v.log[7].complaint = 0 }, v => { v.log.push(v.log[7]) },
    v => { v.log[7].date = '2024-01-01' }, v => { v.log[7].closed = 'true' },
    v => { v.skus.push(v.skus[0].toLowerCase()) }, v => { v.log[0].kind = 'constructor' }
  ]
  for (const mutate of rejects) {
    const data = demoData()
    mutate(data.suppliers[0], data)
    assert.throws(() => parseBackup(JSON.stringify(data)))
  }
  assert.throws(() => parseBackup('{"__proto__":1}'))
  assert.throws(() => parseBackup(' '.repeat(4194305) + JSON.stringify(blank())))
})
test('visit aggregate only, no private keys or strings retained', () => {
  const date = '2026-02-01', asOf = '2026-03-01'
  const items = ['open', 'pending', 'closed', 'excluded', 'open'].map(state => ({ state, id: 'hidden', notes: 'hidden' }))
  const record = snapshot({ date, asOf, items, site: 'hidden' })
  assert.deepEqual(record, { kind: 'visit', date, asOf, open: 2, closed: 1, pending: 1, excluded: 1 })
  const d = demoData()
  d.suppliers[0].log.push(record)
  validate(d)
  assert.throws(() => snapshot({ date, asOf, items: [{ state: 'other' }] }))
  assert.throws(() => snapshot(null))
})
