// SPDX-License-Identifier: MIT
// Optional acceptance check. Requires a working local OCR installation.
'use strict';
const path = require('node:path');
const assert = require('node:assert/strict');
const { readQuote } = require('./index.js');

async function verify() {
  const read = async ext => (await readQuote(path.join(__dirname,'sample.' + ext)))
    .replace(/\r\n/g,'\n').trimEnd();
  const expected = await read('txt');
  for (const ext of ['png','pdf']) {
    const text = await read(ext);
    assert.equal(text,expected);
    console.log('PASS', 'sample.' + ext, 'matches all 10 lines.');
  }
}

verify().catch(err => { console.error(err.message); process.exitCode=1; });
