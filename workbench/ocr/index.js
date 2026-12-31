// SPDX-License-Identifier: MIT
'use strict';
const fs = require('node:fs/promises');
const { execFile } = require('node:child_process');
const os = require('node:os');
const path = require('node:path');

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_TEXT = 128 * 1024;
const win = process.platform === 'win32';
const lineItem = /^([A-Z0-9][A-Z0-9._/-]{0,35})\s+([0-9]{1,7}|[0-9]{1,3}(?:,[0-9]{3}){1,2})\s+(?:US)?\$?(\d{1,7}(?:\.\d{1,2})?)\s+(?:US)?\$?((?:\d{1,12}|\d{1,3}(?:,\d{3}){1,3})(?:\.\d{1,2})?)$/i;
const totalLine = /^(?:GRAND\s+)?TOTAL\s*:?\s*(?:USD|US)?\s*\$?\s*((?:\d{1,12}|\d{1,3}(?:,\d{3}){1,3})(?:\.\d{1,2})?)$/i;
function cents(s) {
  const [whole, fraction = ''] = s.replaceAll(',', '').split('.');
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
}
function parse(text, method = 'text') {
  if (typeof text !== 'string' || Buffer.byteLength(text) > MAX_TEXT ||
      /[\u0000-\u0008\u000b\u000e-\u001f\u007f]/u.test(text)) throw Error('需要有效的 UTF-8 文字，最多 128 KiB。');
  const warnings = new Set();
  const items = [];
  const ids = new Set();
  const skus = new Set();
  const totals = [];
  let sum = 0;
  const lines = text.split(/\r\n?|\n|\f/);
  if (lines.length > 4000) throw Error('訂單行數超出限制。');
  for (const raw of lines) {
    if (raw.length > 1500) throw Error('訂單單行過長。');
    const line = raw.trim().normalize('NFKC').replace(/[–—−]/g, '-').replace(/\s+/g, ' ');
    for (const m of line.matchAll(/\bPO\s*([-#:])\s*([A-Z0-9][A-Z0-9./_-]{0,39})(?![A-Z0-9./_-])/gi)) {
      // A label such as "PO: PO-782" must not change the duplicate-order key.
      const ref = m[2].toUpperCase();
      ids.add(m[1] !== '-' && ref.startsWith('PO-') ? ref : 'PO-' + ref);
    }
    const total = totalLine.exec(line);
    if (total) { totals.push(cents(total[1])); continue; }
    const match = lineItem.exec(line);
    if (!match || /^(?:TOTAL|SUBTOTAL|TAX|FREIGHT|DISCOUNT|SHIPPING)$/i.test(match[1])) {
      if (/^[A-Z0-9]+[-._/][A-Z0-9]+\s+\d/i.test(line) || /\b(?:TAX|FREIGHT|DISCOUNT|SHIPPING)\b.*\d/i.test(line)) {
        warnings.add('有未解析的明細或額外費用，請對照原單。');
      }
      continue;
    }
    if (items.length >= 100) throw Error('每次最多解析 100 列明細。');
    const sku = match[1].toUpperCase();
    const qty = Number(match[2].replaceAll(',', ''));
    const unit = cents(match[3]);
    const amount = cents(match[4]);
    if (!qty || !unit || !amount || qty > 1000000 || unit > 100000000 ||
        !Number.isSafeInteger(qty * unit) || !Number.isSafeInteger(sum + amount)) {
      warnings.add('有數量或金額無效的明細，請人工確認。');
      continue;
    }
    if (qty * unit !== amount) warnings.add(sku + ' 數量乘單價與小計不符。');
    if (skus.has(sku)) warnings.add(sku + ' 重複出現，請核對分批或重複列。');
    skus.add(sku);
    items.push({ sku, qty, price: unit / 100, amount: amount / 100 });
    sum += amount;
  }
  if (ids.size !== 1) warnings.add('找不到唯一的 PO 編號。');
  if (!items.length) warnings.add('沒有可核對的明細，請確認欄位順序或改用文字檔。');
  if (totals.length !== 1) warnings.add('找不到唯一的總價。');
  else if (sum !== totals[0]) warnings.add('明細加總與文件總價不符。');
  if (!/\bUSD\b|\bUS\$/i.test(text) || /\b(?:EUR|CNY|TWD|JPY|GBP|CAD|AUD)\b/i.test(text)) {
    warnings.add('請確認訂單只使用美元。');
  }
  return {
    text, items, poNumber: ids.size === 1 ? [...ids][0] : null,
    total: totals.length === 1 ? totals[0] / 100 : null, method, warnings: [...warnings]
  };
}

function checkSize(width, height) {
  if (!width || !height || width > 4096 || height > 4096 || width * height > 12000000) {
    throw Error('圖片最長邊限 4096 像素，總像素上限為 1200 萬。');
  }
}
function checkImage(b, ext) {
  if (ext === '.png') {
    if (b.length < 33 || b.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a' ||
        b.readUInt32BE(8) !== 13 || b.toString('latin1', 12, 16) !== 'IHDR') throw Error('PNG 格式錯誤。');
    return checkSize(b.readUInt32BE(16), b.readUInt32BE(20));
  }
  if (b.length >= 12 && b.readUInt16BE(0) === 0xffd8) {
    let offset = 2;
    while (offset + 9 < b.length && b[offset] === 0xff) {
      const code = b[offset + 1];
      if (code === 0xff) { offset++; continue; }
      if (code === 0xda || code === 0xd9) break;
      const length = b.readUInt16BE(offset + 2);
      if (length < 2 || offset + 2 + length > b.length) break;
      if ([0xc0, 0xc1, 0xc2].includes(code) && length >= 8) {
        return checkSize(b.readUInt16BE(offset + 7), b.readUInt16BE(offset + 5));
      }
      offset += 2 + length;
    }
  }
  throw Error('JPEG 格式錯誤或不支援。');
}

// No shell interpolation, user-supplied paths or network OCR providers.
function run(exe, args, cwd, timeout, extra = {}) {
  const env = { LANG: 'C', LC_ALL: 'C', OMP_THREAD_LIMIT: '1', ...extra };
  for (const key of ['PATH','SystemRoot','TEMP','TMP','TMPDIR','USERPROFILE','HOME','LOCALAPPDATA',
    'APPDATA','ProgramData','ProgramFiles','WINDIR','TESSDATA_PREFIX']) {
    if (process.env[key]) env[key] = process.env[key];
  }
  return new Promise((resolve, reject) => {
    execFile(exe, args, { cwd, env, windowsHide: true, encoding: 'utf8', timeout,
      killSignal: 'SIGKILL', maxBuffer: MAX_TEXT }, (err, stdout) => {
      if (err) reject(Error(err.code === 'ENOENT' ?
        '本機沒有必要的 OCR 工具。請安裝 Tesseract 和 Poppler，或使用 UTF-8 文字。' :
        '無法辨識。請確認檔案未加密、PDF 不超過三頁，並已安裝英文 OCR。'));
      else resolve(stdout);
    });
  });
}
async function tesseract(file, dir, pdf) {
  const pages = [];
  if (pdf) {
    const info = await run('pdfinfo', [file], dir, 6000);
    const n = Number(/^Pages:\s*(\d+)\s*$/m.exec(info)?.[1]);
    if (!n || n > 3 || /^Encrypted:\s+yes/im.test(info)) throw Error('僅接受 1 至 3 頁未加密 PDF。');
    for (let i = 1; i <= n; i++) {
      const stem = path.join(dir, 'page-' + i);
      await run('pdftoppm', ['-png', '-scale-to', '1800', '-singlefile', '-f', String(i), '-l', String(i), file, stem], dir, 9000);
      pages.push(stem + '.png');
    }
  } else pages.push(file);
  const lines = [];
  for (const page of pages) lines.push(await run('tesseract', [page, 'stdout', '-l', 'eng', '--psm', '6'], dir, 12000));
  return lines.join('\n');
}
let busy = false;
async function extract(buffer, filename) {
  if (!Buffer.isBuffer(buffer) || !buffer.length || buffer.length > MAX_BYTES) throw Error('訂單檔須介於 1 byte 與 5 MiB 之間。');
  const ext = typeof filename === 'string' ? path.extname(filename).toLowerCase() : '';
  if (ext === '.txt') {
    if (buffer.length > MAX_TEXT) throw Error('文字檔超過 128 KiB。');
    let text;
    try { text = new TextDecoder('utf-8', {fatal:true}).decode(buffer); }
    catch { throw Error('請提供 UTF-8 文字。'); }
    return parse(text);
  }
  if (ext === '.pdf') {
    if (buffer.toString('latin1',0,5) !== '%PDF-') throw Error('PDF 格式錯誤。');
  } else if (['.png','.jpeg','.jpg'].includes(ext)) checkImage(buffer,ext);
  else throw Error('支援 PDF、PNG、JPEG 或 UTF-8 TXT。');
  if (busy) throw Error('正在辨識另一筆訂單，請稍後再試。');
  busy = true;
  let dir;
  try {
    dir = await fs.mkdtemp(path.join(os.tmpdir(),'order-read-'));
    const file = path.join(dir,'input' + ext);
    await fs.writeFile(file,buffer,{flag:'wx',mode:0o600});
    if (win && process.env.HOVLEM_OCR_ENGINE !== 'tesseract') {
      const exe = path.join(process.env.SystemRoot, 'System32','WindowsPowerShell','v1.0','powershell.exe');
      const script = await fs.readFile(path.join(__dirname,'windows-ocr.ps1'),'utf8');
      const text = await run(exe, ['-NoProfile','-NoLogo','-NonInteractive','-Command',script],dir,22000,
        {WORKBENCH_OCR_INPUT:file});
      return parse(text,'windows-ocr');
    }
    return parse(await tesseract(file,dir,ext === '.pdf'),'tesseract');
  } finally {
    try { if (dir) await fs.rm(dir,{recursive:true,force:true,maxRetries:3}); }
    finally { busy = false; }
  }
}
module.exports = { extract, parse };
