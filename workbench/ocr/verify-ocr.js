// SPDX-License-Identifier: MIT
// Optional acceptance check. Requires an installed OCR engine.
'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
const { extract } = require('./index.js');
async function verify() {
  for (const name of ['sample-po.png','sample-po.pdf']) {
    const bytes = await fs.readFile(path.join(__dirname,name));
    const result = await extract(bytes,name);
    assert.match(result.method,/^(windows-ocr|tesseract)$/);
    assert.equal(result.poNumber,'PO-782');
    assert.equal(result.total,2540);
    assert.deepEqual(result.items,[
      {sku:'P-20',qty:300,price:5.2,amount:1560},
      {sku:'P-21',qty:200,price:4.9,amount:980}
    ]);
    assert.deepEqual(result.warnings,[]);
    console.log('PASS',name,result.method,result.poNumber,result.items.length,'lines, USD',result.total);
  }
}
verify().catch(err=>{ console.error(err.message); process.exitCode=1; });
