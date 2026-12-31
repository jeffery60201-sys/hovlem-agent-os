// SPDX-License-Identifier: MIT
'use strict';

const { randomBytes, scrypt, timingSafeEqual, createHash } = require('node:crypto');
const derive = require('node:util').promisify(scrypt);

function problem(status, message) {
  throw Object.assign(new Error(message), { status });
}
function label(value, name, max) {
  if (typeof value !== 'string' || value.length > max * 2) problem(400, name + '格式不正確。');
  const v = value.normalize('NFKC').trim();
  if (!v || v.length > max || /[\p{Cc}\p{Cf}\u2028\u2029]/u.test(v)) {
    problem(400, name + '須為 1 至 ' + max + ' 字的單行文字。');
  }
  return v;
}
function identifier(value, name) {
  const id = label(value, name, 40).toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9_.\/-]{0,39}$/.test(id)) problem(400, name + '請使用英數開頭的識別碼。');
  return id;
}
function passwordInput(value) {
  if (typeof value !== 'string' || value.length < 10 || value.length > 128) {
    problem(400, '密碼長度需為 10 至 128 字元。');
  }
  return value;
}
async function passwordHash(password, saved = null) {
  const salt = saved ? saved.split(':')[0] : randomBytes(16).toString('hex');
  const hash = await derive(passwordInput(password), salt, 64, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
  if (!saved) return salt + ':' + hash.toString('hex');
  return timingSafeEqual(hash, Buffer.from(saved.split(':')[1], 'hex'));
}
function digest(token) {
  if (typeof token !== 'string' || !/^[a-zA-Z0-9_-]{43}$/.test(token)) problem(401, '請重新登入。');
  return createHash('sha256').update(token).digest('hex');
}
function numericString(v) {
  if (typeof v === 'string') return v.trim();
  return typeof v === 'number' ? String(v) : '';
}
function toCents(value) {
  const raw = numericString(value);
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(raw)) problem(400, '金額須為正數美元，最多兩位小數。');
  const [whole, fraction = ''] = raw.split('.');
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (cents < 1 || cents > 100000000) problem(400, '單價須為 US$0.01 至 US$1,000,000。');
  return cents;
}
function normalizeOrder(input) {
  const poNumber = identifier(input?.poNumber, '採購單號');
  const source = input.items;
  if (input.currency !== undefined && input.currency !== 'USD') problem(400, '本範例只接受 USD。');
  if (!Array.isArray(source) || !source.length || source.length > 50) problem(400, '訂單需要 1 至 50 筆明細。');
  const seen = new Set();
  let totalCents = 0;
  const items = Array.from(source, item => {
    const sku = identifier(item?.sku, '料號');
    if (seen.has(sku)) problem(400, '同張訂單請先核對重複料號 ' + sku + '。');
    seen.add(sku);
    const raw = numericString(item.qty);
    if (!/^[1-9]\d{0,6}$/.test(raw) || Number(raw) > 1000000) problem(400, '件數須為 1 至 1,000,000 的整數。');
    const qty = Number(raw);
    const cents = toCents(item.price);
    const lineCents = qty * cents;
    totalCents += lineCents;
    return { sku, qty, price: cents / 100, amount: lineCents / 100 };
  });
  // Cap amounts before returning dollar values so individual cents are preserved.
  if (totalCents > 100000000000000) problem(400, '總額超過本範例可處理的上限。');
  if (input.declaredTotal != null) {
    const raw = numericString(input.declaredTotal);
    if (!/^\d{1,13}(\.\d{1,2})?$/.test(raw)) problem(400, '原單總額格式不正確。');
    const [whole, fraction = ''] = raw.split('.');
    if (Number(whole) * 100 + Number(fraction.padEnd(2, '0')) !== totalCents) {
      problem(409, '原單總額與明細計算不符，請先確認數量、單價與額外費用。');
    }
  }
  return { poNumber, items, totalCents };
}

module.exports = { problem, label, passwordHash, digest, normalizeOrder };
