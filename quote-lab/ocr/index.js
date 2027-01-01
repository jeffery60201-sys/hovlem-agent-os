// SPDX-License-Identifier: MIT
'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const { extract } = require('../../workbench/ocr/index.js');

// Explicit local files only. This adapter must not become a remote path API.
async function readQuote(file) {
  if (typeof file !== 'string' || !file.trim() || file.includes('\0') ||
      /^(?:[a-z][a-z0-9+.-]*:|[\\/]{2})/i.test(file) && !/^[a-z]:[\\/]/i.test(file)) {
    throw Error('Provide a local file path.');
  }
  const ext = path.extname(file).toLowerCase();
  if (!['.txt','.pdf','.png','.jpeg','.jpg'].includes(ext)) {
    throw Error('Use a TXT, PNG, JPEG or PDF file.');
  }
  const limit = ext === '.txt' ? 128 * 1024 : 5 * 1024 * 1024;
  const info = await fs.lstat(file);
  if (!info.isFile() || info.size < 1 || info.size > limit) {
    throw Error('Expected a nonempty regular file within the size limit.');
  }
  const stream = await fs.open(file, 'r');
  try {
    const data = Buffer.alloc(info.size + 1);
    let offset = 0;
    while (offset < data.length) {
      const { bytesRead } = await stream.read(data, offset, data.length - offset);
      if (!bytesRead) break;
      offset += bytesRead;
    }
    if (offset !== info.size) throw Error('File changed during read.');
    // Reuse the OCR engine only. The purchase-order parser has different fields.
    const { text } = await extract(data.subarray(0, offset), 'quote' + ext);
    if (!text.trim()) throw Error('No readable text. Please check the source.');
    return text;
  } finally {
    await stream.close();
  }
}

module.exports = { readQuote };
