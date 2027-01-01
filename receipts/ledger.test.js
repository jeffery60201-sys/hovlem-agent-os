// SPDX-License-Identifier: MIT
'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { create, draft } = require('./ledger.js')

const a = { id: 'GR-01', batch: 'A', qty: 688 }
const b = { id: 'GR-02', batch: 'B', qty: 500 }
const c = { id: 'GR-03', batch: 'A', qty: 12 }
function partial() {
  const book = create()
  assert.equal(book.receive(a), 'posted')
  assert.equal(book.receive(b), 'posted')
  return book
}

test('A is short by 12 while all of B remains open', () => {
  const book = create()
  book.receive(a)
  const view = book.snapshot()
  assert.equal(view.received, 688)
  assert.equal(view.open, 512)
  assert.deepEqual(view.lines.map(row => row.open), [12, 500])
})

test('a retry of the second receipt keeps 1,188 in stock and 12 open', () => {
  const book = partial()
  const state = book.snapshot()
  assert.equal(state.received, 1188)
  assert.equal(state.open, 12)
  assert.equal(state.entries, 2)
  assert.equal(book.receive({ ...b }), 'retry')
  assert.deepEqual(book.snapshot(), state)
})

test('a new receipt closes A and late retries leave it closed', () => {
  const book = partial()
  assert.equal(book.receive(c), 'posted')
  for (const entry of [a, b, c]) assert.equal(book.receive(entry), 'retry')
  assert.equal(book.snapshot().open, 0)
  assert.equal(book.snapshot().entries, 3)
  assert.deepEqual(book.snapshot().lines.map(row => row.received), [700, 500])
})

test('a conflicting ID never overwrites a batch or its quantity', () => {
  const book = partial()
  const before = book.snapshot()
  for (const edit of [{ qty: 499 }, { batch: 'A' }]) {
    assert.equal(book.receive({ ...b, ...edit }), 'conflict')
    assert.equal(book.dismiss().reason, 'conflict')
    assert.deepEqual(book.snapshot(), before)
  }
})

test('overdelivery holds the whole receipt even if the other batch is open', () => {
  const book = create()
  book.receive(a)
  const before = book.snapshot()
  assert.equal(book.receive({ ...c, qty: 13 }), 'over')
  assert.equal(book.dismiss().reason, 'over')
  assert.deepEqual(book.snapshot(), before)
  assert.equal(book.receive(c), 'posted')
  book.receive(b)
  assert.equal(book.receive({ ...c, id: 'EXTRA' }), 'over')
  assert.equal(book.snapshot().received, 1200)
})

test('invalid quantities, IDs and batch names leave no ledger entries', () => {
  const book = create()
  for (const qty of [0, -1, 0.5, '12', NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(book.receive({ ...a, qty }), 'invalid')
  }
  for (const batch of ['C', '__proto__', ['A']]) assert.equal(book.receive({ ...a, batch }), 'invalid')
  for (const id of ['', ' ', 'bad id', null]) assert.equal(book.receive({ ...a, id }), 'invalid')
  assert.equal(book.snapshot().entries, 0)
})

test('external edits to submitted objects or snapshots do not rewrite history', () => {
  const book = create()
  const entry = { ...a }
  book.receive(entry)
  entry.qty = 1
  book.snapshot().lines[0].received = 0
  assert.equal(book.receive(a), 'retry')
  assert.equal(book.snapshot().lines[0].received, 688)
  assert.equal(create().snapshot().received, 0)
})

test('the draft separates 12 confirmed missing units from 500 still planned', () => {
  const book = create()
  assert.equal(draft(book.snapshot(), '15:00'), '')
  book.receive(a)
  const first = draft(book.snapshot(), '15:00')
  assert.match(first, /Batch A arrived 12 units short \(688 of 700 received\)/)
  assert.match(first, /500 units planned for batch B haven’t arrived yet/)
  assert.doesNotMatch(first, /512 units short/)
  book.receive(b)
  const letter = draft(book.snapshot(), '15:00')
  assert.match(letter, /1,188 of the 1,200/)
  assert.match(letter, /Batch A arrived 12 units short/)
  assert.doesNotMatch(letter, /batch B/i)
  assert.match(letter, /don’t have a confirmed delivery date/)
  assert.match(letter, /status update by 3:00 PM ET on the next business day/)
})

test('changing or clearing the update time never sets a delivery date', () => {
  const state = partial().snapshot()
  assert.match(draft(state, '00:30'), /12:30 AM ET/)
  assert.match(draft(state, '12:05'), /12:05 PM ET/)
  assert.match(draft(state, '17:45'), /5:45 PM ET/)
  for (const value of ['', '25:00', undefined]) {
    assert.doesNotMatch(draft(state, value), /next business day|undefined|NaN/)
  }
})

test('the final receipt replaces the shortage draft with a closing note', () => {
  const book = partial()
  book.receive(c)
  const text = draft(book.snapshot(), '15:00')
  assert.match(text, /received all 1,200/)
  assert.doesNotMatch(text, /PM ET|delivery date|12 units outstanding/)
})

test('a pending review freezes receipts and the draft until explicit dismissal', () => {
  const book = partial()
  const before = book.snapshot()
  assert.equal(book.receive({ ...c, qty: 13 }), 'over')
  const pending = book.snapshot()
  assert.equal(pending.open, 12)
  assert.equal(draft(pending, '15:00'), '')
  assert.equal(book.receive(c), 'pending')
  assert.equal(book.receive(b), 'pending')
  assert.deepEqual(book.snapshot(), pending)
  assert.equal(book.dismiss().id, c.id)
  assert.deepEqual(book.snapshot(), before)
  assert.match(draft(book.snapshot(), '15:00'), /12 units outstanding/)
  assert.equal(book.receive(c), 'posted')
})

test('even after closing, conflicting or excess receipts pause the closing note', () => {
  const book = partial()
  book.receive(c)
  const complete = book.snapshot()
  for (const change of [{ ...b, qty: 499 }, { ...c, id: 'EX-01', qty: 13 }]) {
    const result = book.receive(change)
    assert(['over', 'conflict'].includes(result))
    assert.equal(book.snapshot().pending.reason, result)
    assert.equal(book.snapshot().received, 1200)
    assert.equal(draft(book.snapshot(), '15:00'), '')
    assert.equal(book.dismiss().id, change.id)
    assert.deepEqual(book.snapshot(), complete)
    assert.match(draft(book.snapshot(), '15:00'), /Receipt complete/)
  }
})
