// SPDX-License-Identifier: MIT
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { sample, rank } = require('./prospects.js');

test('six fresh fictional records produce five sorted, normalized prospects', () => {
  const rows = sample();
  const original = structuredClone(rows);
  assert.equal(rows.length, 6);
  assert.ok(rows.every(row => /\.example(?:\/|$)/i.test(row.domain)));
  const results = rank(rows);
  assert.deepEqual(rows, original);
  assert.deepEqual(results.map(row => [row.domain, row.score, row.status]), [
    ['alderwick.example', 100, 'NEW'],
    ['juniperquay.example', 95, 'NEW'],
    ['lakecreek.example', 35, 'REVIEW'],
    ['harborfoil.example', 0, 'BLOCKED'],
    ['pinehaven.example', 0, 'CONTACTED'],
  ]);
  for (const row of results) {
    assert.ok(row.reasons.length && row.reasons.every(reason => /\p{Script=Han}/u.test(reason)));
    if (row.status === 'NEW') {
      assert.match(row.draft, /^Subject: LT-12 Rev B lantern[^\n]*\n\nHello /);
      assert.ok(row.draft.includes(row.company));
    } else assert.equal(row.draft, '');
  }
  rows[0].blocked = true;
  assert.deepEqual(sample(), original);
});

test('a matching alias cannot hide prior contact or a block, in either order', () => {
  const fresh = { ...sample()[0], company: 'Fresh Alias', domain: '  HTTPS://www.Fir.Example.:443/seasonal?ref=1  ' };
  const prior = { ...fresh, company: 'Earlier Name', domain: 'fir.example', contacted: true };
  const block = { domain: 'http://FIR.EXAMPLE', blocked: true };
  for (const rows of [[fresh, prior], [prior, fresh], [block, fresh, prior], [prior, fresh, block]]) {
    const [row, ...rest] = rank(rows, 'fresh alias');
    assert.equal(rest.length, 0);
    assert.equal(row.domain, 'fir.example');
    assert.equal(row.contacted, true);
    assert.equal(row.blocked, rows.includes(block));
    assert.equal(row.status, rows.includes(block) ? 'BLOCKED' : 'CONTACTED');
    assert.equal(row.draft, '');
  }
});

test('queries search only supplied records and support Chinese and English aliases', () => {
  const local = [{ ...sample()[0], company: '  Aster   Home ', country: '美國', channel: '進口商', category: '節慶裝飾' }];
  const [row] = rank(local, '  United States  ImPoRtEr   Décor ');
  assert.equal(row.company, 'Aster Home');
  assert.equal(row.status, 'NEW');
  assert.deepEqual(rank(local, '美國 季節裝飾 進口商'), [row]);
  assert.deepEqual(rank(sample(), '批發商 Juniper').map(r => r.company), ['Juniper Quay Wholesale']);
  assert.deepEqual(rank(local, 'Juniper'), []);
  assert.deepEqual(rank([], 'alderwick.example'), []);
  assert.deepEqual(rank(sample(), '.*'), []);
});

test('missing or malformed flags and conflicting entries prevent a draft', () => {
  const [valid] = sample();
  for (const change of [
    { blocked: 'false' }, { contacted: 0 }, { blocked: undefined }, { contacted: 'true' },
    { company: ' ' }, { company: 'Header\nBcc: alias' }, { company: '<img>' },
    { country: null }, { category: 'Kitchenware' }, { channel: 'Retailer' }, { country: 'CA' },
  ]) {
    const changed = { ...valid, ...change };
    for (const rows of [[changed], [valid, changed], [changed, valid]]) {
      const [row] = rank(rows);
      assert.equal(row.status, 'REVIEW');
      assert.equal(row.draft, '');
    }
  }
});

test('invalid inputs and unusable or ambiguous hosts do not create candidates', () => {
  assert.deepEqual(rank(null), []);
  assert.deepEqual(rank(sample(), 42), []);
  assert.deepEqual(rank(sample(), '\u0000'), []);
  assert.deepEqual(rank([null, 'unknown', {}, []]), []);
  const bad = [null, ' ', 'local', 'bad host.example', '-bad.example', 'bad..example',
    'https://alias@firm.example', 'file://firm.example', 'firm.example:65536', 'firm.example\\host'];
  assert.deepEqual(rank(bad.map(domain => ({ ...sample()[0], domain }))), []);
});

test('international host names deduplicate but distinct subdomains remain separate', () => {
  const [valid] = sample();
  const host = '燈籠.example';
  const rows = rank([
    { ...valid, domain: host },
    { ...valid, domain: new URL('https://' + host).hostname, blocked: true },
    { ...valid, domain: 'shop.' + host },
  ]);
  assert.deepEqual(rows.map(r => r.status), ['NEW', 'BLOCKED']);
});

test('classic browser script works without CommonJS, network or DOM objects', () => {
  const context = { URL };
  vm.runInNewContext(fs.readFileSync(require.resolve('./prospects.js'), 'utf8'), context);
  const api = context.TradeProspects;
  assert.deepEqual(JSON.parse(JSON.stringify(api.rank(api.sample()))), rank(sample()));
});
