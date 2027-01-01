// SPDX-License-Identifier: MIT
'use strict'
const http = require('node:http')
const { Readable } = require('node:stream')
const { EventEmitter } = require('node:events')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { generate } = require('./index.js')

const input = {
  question: 'How many LEDs?',
  result: {
    status: 'FOUND', revision: 'B', answer: 'Original extract.',
    citations: [
      { id: 'PACK', revision: 'B', text: 'Carton details.' },
      { id: 'SPEC-B', revision: 'B', section: '§1.3', text: 'Two LEDs.' }
    ]
  }
}
const info = { details: { format: 'gguf' }, model_info: { arch: 'mock' } }
const reply = obj => ({ done: true, message: { content: JSON.stringify(obj) } })
const vectors = { embeddings: [[1, 0], [0, 2], [3, 4]] }
const valid = [info, info, vectors, reply({ refs: [1] })]

function fake(t, queue = []) {
  const names = ['HOVLEM_EMBED_MODEL', 'HOVLEM_OLLAMA_MODEL']
  const requests = []
  for (const key of names) {
    const old = process.env[key]
    process.env[key] = key === names[0] ? 'embed:small' : 'model:latest'
    t.after(() => {
      if (old === undefined) delete process.env[key]
      else process.env[key] = old
    })
  }
  // Intercept the entire request API before any connection can be opened.
  t.mock.method(http, 'request', (options, callback) => {
    const req = new EventEmitter()
    req.end = body => {
      const next = queue.shift()
      requests.push({ options, data: JSON.parse(body) })
      if (!next) return req.emit('error', new Error('offline'))
      const res = Readable.from([Buffer.from(JSON.stringify(next))])
      res.statusCode = next.statusCode || 200
      callback(res)
    }
    return req
  })
  return requests
}

test('only approved passages enter dense ranking and extractive generation', async t => {
  const calls = fake(t, [...valid])
  const output = await generate(input)
  assert.equal(output.mode, 'local')
  assert.equal(output.requiresHumanReview, true)
  assert.equal(output.draft, '[SPEC-B §1.3] Two LEDs.')
  assert.equal(output.citations[0].denseScore, 0.6)
  assert.deepEqual(calls.map(x => x.options.path), ['/api/show', '/api/show', '/api/embed', '/api/chat'])
  assert.ok(calls.every(x => x.options.hostname === '127.0.0.1' && x.options.port === 11434 &&
    x.options.method === 'POST' && x.options.agent === false))
  assert.deepEqual(calls[2].data.input, [input.question, 'Carton details.', 'Two LEDs.'])
  const { evidence } = JSON.parse(calls[3].data.messages[1].content)
  assert.deepEqual(evidence.map(x => x.text), ['Two LEDs.', 'Carton details.'])
  assert.equal(input.result.citations[0].id, 'PACK')
})

test('no evidence, missing model or unsafe tag makes zero requests', async t => {
  const calls = fake(t)
  const result = { status: 'NO_EVIDENCE', revision: 'B', answer: 'Check source.', citations: [] }
  assert.equal((await generate({ ...input, result })).reason, 'NO_EVIDENCE')
  for (const tag of ['model:cloud', 'cloud-model', 'https://example.invalid', 'owner/model']) {
    process.env.HOVLEM_OLLAMA_MODEL = tag
    assert.equal((await generate(input)).reason, 'INVALID_MODEL')
  }
  delete process.env.HOVLEM_EMBED_MODEL
  assert.equal((await generate(input)).reason, 'NOT_CONFIGURED')
  assert.equal(calls.length, 0)
})

test('both selected models must pass local GGUF checks before text is sent', async t => {
  const calls = fake(t, [info, { ...info, remote_model: 'elsewhere' }, { ...info, remote_host: 'remote' }, {}])
  for (let i = 0; i < 3; i++) assert.equal((await generate(input)).reason, 'MODEL_NOT_LOCAL')
  assert.ok(calls.every(x => x.options.path === '/api/show' && Object.keys(x.data).join() === 'model'))
})

test('redirects and offline servers fall back to the deterministic answer', async t => {
  const calls = fake(t, [{ statusCode: 302 }])
  for (let i = 0; i < 2; i++) {
    const report = await generate(input)
    assert.equal(report.reason, 'LOCAL_RUN_FAILED')
    assert.equal(report.draft, input.result.answer)
  }
  assert.equal(calls.length, 2)
})

test('incomplete, zero and inconsistent vectors are never sent to chat', async t => {
  const bad = [[], [[1], [0], [3]], [[1], [1, 2], [3]]]
  const calls = fake(t, bad.flatMap(embeddings => [info, info, { embeddings }]))
  for (const _ of bad) assert.equal((await generate(input)).reason, 'LOCAL_RUN_FAILED')
  assert.ok(calls.every(x => x.options.path !== '/api/chat'))
})

test('invented claims, invalid references and incomplete responses cannot enter a draft', async t => {
  const bad = [
    reply({ refs: [1], promise: 'We will ship 99 units.' }),
    reply({ refs: [1, 1] }), reply({ refs: [3] }), reply({ refs: ['1'] }),
    { ...reply({ refs: [1] }), done_reason: 'length' },
    { done: true, message: { content: 'We will ship 99 units.' } }
  ]
  fake(t, bad.flatMap(r => [info, info, vectors, r]))
  for (const _ of bad) {
    const report = await generate(input)
    assert.equal(report.mode, 'fallback')
    assert.equal(report.draft, input.result.answer)
    assert.equal(report.requiresHumanReview, true)
  }
})

test('model can abstain without losing the original citations', async t => {
  fake(t, [info, info, vectors, reply({ refs: [] })])
  const report = await generate(input)
  assert.equal(report.reason, 'ABSTAINED')
  assert.deepEqual(report.citations, input.result.citations)
})

test('a revision mismatch discloses no passage and makes no model calls', async t => {
  const calls = fake(t)
  const report = await generate({ ...input, result: { ...input.result, revision: 'A' } })
  assert.equal(report.reason, 'REVISION_MISMATCH')
  assert.equal(report.draft, '')
  assert.deepEqual(report.citations, [])
  assert.equal(calls.length, 0)
})
