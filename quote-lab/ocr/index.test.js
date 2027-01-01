// SPDX-License-Identifier: MIT
'use strict';
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readQuote } = require('./index.js');

async function sampleFile(t, contents, name='source.txt') {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'quote-ocr-test-'));
  t.after(() => fs.rm(folder, { recursive:true, force:true }));
  const file = path.join(folder, name);
  await fs.writeFile(file, contents);
  return file;
}

test('extracts the original text and preserves both monetary fields', async () => {
  const file = path.join(__dirname,'sample.txt');
  const text = await readQuote(file);
  assert.equal(text, await fs.readFile(file, 'utf8'));
  assert.match(text, /^Quote: Q-1042\r?$/m);
  assert.match(text, /^Unit: USD 5\.40\r?$/m);
  assert.match(text, /^Total: USD 6480\.00\r?$/m);
});
test('keeps OCR-like ambiguities for manual review and treats the filename literally', async t => {
  const raw = 'SKU: LT-I2\nUnit: USD 5.O0';
  const file = await sampleFile(t, raw, 'revision B & trial.TXT');
  assert.equal(await readQuote(file), raw);
});
test('rejects empty, blank, oversized, malformed and binary text', async t => {
  for (const input of ['', '\r\n  ', Buffer.alloc(128 * 1024 + 1,65), Buffer.from([0xff]), 'A\0B']) {
    await assert.rejects(readQuote(await sampleFile(t, input)));
  }
});
test('rejects URLs, non-files and unsupported inputs before invoking OCR', async t => {
  for (const value of [null, '', 'https://example.invalid/a.png', '//example.invalid/b.pdf', 'ftp://example.invalid/a.txt', 'file:///a.txt', 'file.csv']) {
    await assert.rejects(readQuote(value), /local file|Use a TXT/);
  }
  const file = await sampleFile(t, 'text');
  const dir = path.join(path.dirname(file),'dir.txt');
  await fs.mkdir(dir);
  await assert.rejects(readQuote(dir), /regular file/);
});
test('image and PDF signatures and size limits are checked even without OCR software', async t => {
  for (const ext of ['png','pdf','jpg']) {
    const file = await sampleFile(t, 'plain text', 'invalid.'+ext);
    await assert.rejects(readQuote(file), /格式/);
  }
  const huge = await sampleFile(t, Buffer.alloc(5 * 1024 * 1024 + 1), 'large.pdf');
  await assert.rejects(readQuote(huge), /size limit/);
});
