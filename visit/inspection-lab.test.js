// SPDX-License-Identifier: MIT
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const lab = require('./inspection-lab.js')
const vision = require('./vision.js')
const W = 384, H = 256

const expected = {
  same: 'clear', dimmer: 'clear', brighter: 'clear', shift: 'clear', noise: 'clear',
  defect: 'suspect', 'defect-dim': 'suspect', rotated: 'retake', dark: 'retake', far: 'retake'
}

test('three synthetic products × ten camera conditions', () => {
  assert.deepEqual(lab.products, ['lantern', 'carton', 'plush'])
  for (const product of lab.products) {
    const results = lab.assess(product)
    assert.equal(results.length, 10)
    assert.deepEqual(results.map(item => item.id), Object.keys(expected))
    for (const row of results) {
      const label = product + ' / ' + row.id
      assert.equal(row.product, product)
      assert.equal(row.expected, expected[row.id], label)
      assert.equal(row.actual, expected[row.id], label)
      assert.equal(row.boxes > 0, row.actual === 'suspect', label)
    }
  }
})

test('detected boxes cover known changes in sample coordinates', () => {
  const locations = {
    lantern: [[194, 143], [181, 176]],
    carton: [[256, 150]],
    plush: [[233, 109]]
  }
  for (const product of lab.products) {
    const reference = lab.make(product)
    const damaged = lab.make(product, true)
    assert.equal(reference.length, W * H * 4)
    assert.deepEqual(lab.camera(reference), reference)
    for (const [dx, dy] of [[0, 0], [4, -3]]) {
      const sample = lab.camera(damaged, 0, -10, dx, dy)
      const result = vision.compare(reference, sample, W, H)
      assert.equal(result.status, 'suspect', product)
      assert.equal(result.boxes.length, locations[product].length)
      for (const [x, y] of locations[product]) {
        assert.ok(result.boxes.some(box => box.x <= x + dx && x + dx < box.x + box.w &&
          box.y <= y + dy && y + dy < box.y + box.h), product)
      }
    }
  }
})

test('unusable damaged images require a retake, with no defect boxes', () => {
  for (const product of lab.products) {
    const ref = lab.make(product)
    const damage = lab.make(product, true)
    for (const args of [[0, -100], [12], [0, 0, 47, -26]]) {
      const r = vision.compare(ref, lab.camera(damage, ...args), W, H)
      assert.equal(r.status, 'retake', product)
      assert.deepEqual(r.boxes, [])
    }
  }
  assert.throws(() => lab.make('unrecognized'))
})
