// SPDX-License-Identifier: MIT
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { extract, parse } = require('./index.js');

const sample = fs.readFileSync(path.join(__dirname,'sample-po.txt'));
const text = sample.toString('utf8');
const expected = [
  { sku:'P-20', qty:300, price:5.2, amount:1560 },
  { sku:'P-21', qty:200, price:4.9, amount:980 }
];

test('extract order lines, unit prices and total without reading a user path', async () => {
  const result = await extract(sample,'../untrusted name.TXT');
  assert.equal(result.poNumber,'PO-782');
  assert.equal(result.total,2540);
  assert.equal(result.method,'text');
  assert.deepEqual(result.items,expected);
  assert.deepEqual(result.warnings,[]);
});
test('a PO label preserves the canonical number, even with repeated page headers', () => {
  for(const label of ['PO: PO-782', 'po# po-782', 'PO: 782', 'PO#782']) {
    const result = parse(text.replace('PO-782', label) + '\nPO-782');
    assert.equal(result.poNumber, 'PO-782');
    assert.deepEqual(result.warnings, []);
  }
  assert.equal(parse('PO: PO-782\nPO# PO-783').poNumber, null);
  assert.equal(parse('PO-PO-782').poNumber, 'PO-PO-782');
});
test('normalize case and thousands separators, keep the original text', () => {
  const variant = text.replace('2540.00','2,540.00').replace('1560.00','$1,560.00').toLowerCase();
  const result = parse(variant);
  assert.equal(result.text,variant);
  assert.equal(result.poNumber,'PO-782');
  assert.deepEqual(result.items,expected);
  assert.deepEqual(result.warnings,[]);
});
test('use exact cents and report line or document inconsistencies separately', () => {
  assert.deepEqual(parse('PO-123\nABC 3 0.10 0.30\nTOTAL USD 0.30').warnings,[]);
  assert.match(parse(text.replace('5.20','5.21')).warnings.join(),/乘單價/);
  assert.match(parse(text.replace('2540.00','2540.01')).warnings.join(),/加總/);
  assert.match(parse(text.replace('P-21','P-20')).warnings.join(),/重複/);
  assert.match(parse(text.replace('USD','EUR')).warnings.join(),/美元/);
});
test('missing or ambiguous fields are never silently filled from a previous order', () => {
  const ambiguous = parse(text + '\nPO-888\nTOTAL USD 2540.00');
  assert.equal(ambiguous.poNumber,null);
  assert.equal(ambiguous.total,null);
  assert.equal(ambiguous.warnings.length,2);
  const unknown = parse('No legible fields');
  assert.equal(unknown.poNumber,null);
  assert.equal(unknown.total,null);
  assert.deepEqual(unknown.items,[]);
  assert.ok(unknown.warnings.length > 0);
});
test('unsupported decimals, extra fees or zero quantities need human attention', () => {
  assert.ok(parse(text.replace('5.20','5.201')).warnings.length);
  assert.ok(parse(text + '\nFREIGHT 2.50').warnings.length);
  assert.ok(parse(text.replace('300','0')).warnings.length);
  assert.throws(() => parse('x'.repeat(1501)), /單行/);
  assert.throws(() => parse('P-20 1 1 1\n'.repeat(101)), /100/);
});
test('reject unsupported, mislabelled, oversized and malformed uploads before OCR', async () => {
  for (const ext of ['pdf','jpeg','png','exe']) await assert.rejects(extract(sample,'x.' + ext));
  await assert.rejects(extract(Buffer.alloc(5 * 1024 * 1024 + 1),'x.pdf'),/MiB/);
  await assert.rejects(extract(Buffer.alloc(128 * 1024 + 1),'x.txt'),/KiB/);
  await assert.rejects(extract(Buffer.from([255,255]),'x.txt'),/UTF-8/);
  await assert.rejects(extract(Buffer.from([0,0,0]),'x.txt'),/UTF-8/);
  await assert.rejects(extract(Buffer.alloc(0),'x.txt'));
});
test('oversized image dimensions are rejected before decompression', async () => {
  const png = fs.readFileSync(path.join(__dirname,'sample-po.png')).subarray(0,33);
  png.writeUInt32BE(4096,16);
  png.writeUInt32BE(4096,20);
  await assert.rejects(extract(png,'fixture.png'),/像素/);
  const jpg = Buffer.from('ffd8ffc0001108ffffffff03011100021101031101ffd9','hex');
  await assert.rejects(extract(jpg,'fixture.jpg'),/像素/);
});
