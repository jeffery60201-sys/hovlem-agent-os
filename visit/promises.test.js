// SPDX-License-Identifier: MIT
// Run with node --test promises.test.js. All examples are fictional.
'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const { analyze, samples } = require('./promises.js');

function check(text, expected, date = '') {
  const result = analyze(text);
  assert.equal(result.status, expected, JSON.stringify(result));
  assert.equal(result.date, date);
  assert.ok(text.includes(result.evidence));
  for (const key of ['reason', 'reasonEn', 'next', 'nextEn']) assert.ok(result[key]);
  for (const event of result.events) {
    assert.ok(text.split(/\r\n?|\n/)[event.line - 1].includes(event.source));
    assert.ok(event.source.includes(event.date));
  }
  if (date) assert.ok(result.evidence.includes(date));
  return result;
}

for (const item of samples) test(item.text, () => check(item.text, item.expected, item.date));

test('sales wishes and checking are not a commitment', () => {
  const result = check('業務希望 1/15 出貨，工廠說要再確認。', 'pending');
  assert.equal(result.requested, '1/15');
  assert.deepEqual(result.events.map(e => e.speaker), ['sales', 'factory']);
});
test('buyer date persists across a rejected date and a replacement', () => {
  const result = check('買家希望 1/12 出貨。廠方回信，1/12 趕不上，本批確定 1/16 出貨。', 'confirmed', '1/16');
  assert.equal(result.requested, '1/12');
  assert.deepEqual(result.events.map(e => e.action), ['wish', 'withdrawn', 'confirmed']);
});
test('a commitment survives an unrelated sample', () => {
  const result = check('SKU: K1-9 批次: T03\n工廠確認本批大貨 1/15 出貨。\n工廠確認 1/14 寄樣。', 'confirmed', '1/15');
  assert.equal(result.sku, 'K1-9');
  assert.equal(result.batch, 'T03');
});
test('withdrawal preserves original history', () => {
  const result = check('工廠昨日確認 1/15 出貨、今早取消排程，等通知', 'withdrawn');
  assert.equal(result.events[0].date, '1/15');
  assert.equal(result.events[1].action, 'withdrawn');
});
test('conditions stay attached', () => {
  const result = check('工廠說若確認包裝，1/15 才能出貨', 'conditional');
  assert.match(result.events[0].condition, /確認包裝/);
  check('Factory confirms dispatch on June 5 if the buyer approves artwork.', 'conditional');
  check('Factory: Subject to approval, we will ship on June 5.', 'conditional');
});
test('explicit revisions and conflicting dates', () => {
  check('工廠確認 3/8 出貨。\n工廠更正為 3/9 出貨，確認無誤。', 'confirmed', '3/9');
  check('工廠確認 3/8 出貨。\n工廠確認 3/9 出貨。', 'pending');
  check('Factory confirms shipment on 8/3 or 8/4.', 'pending');
  check('廠方確認 3/8 至 3/10 出貨', 'pending');
});
test('dates are literal and calendar bounds are checked', () => {
  for (const literal of ['1/09', '9月7日', '2028年2月29日', '2028-02-29', 'May 19, 2028', '5 August 2027']) {
    check('Factory confirms bulk shipment on ' + literal + '.', 'confirmed', literal);
  }
  for (const d of ['2027-02-29', '2/31', '14/14', '0月15日', 'next Tuesday', 'tomorrow', '']) {
    check('Factory confirms shipment on ' + d, 'pending');
  }
});
test('actual dispatch is not a future promise', () => {
  check('工廠表示已於 1/15 出貨', 'shipped');
  check('Factory confirms goods will be shipped on 6/19.', 'confirmed', '6/19');
  check('Factory: Goods have not shipped on 6/19.', 'pending');
});
test('separate orders fail closed', () => {
  for (const pair of ['SKU R1, SKU R2', '批次 M1、批次 M2', 'PO A11 / PO A12', 'SKU M1/M2']) {
    check(pair + '\n工廠確認 1/15 出貨', 'pending');
  }
});
test('authorship is explicit, email headers are bounded, quoted history is ignored', () => {
  check('From: Factory\nSubject: Bulk shipment\nWe confirm shipment on 11/6.\n> Buyer: ship on 11/1.', 'confirmed', '11/6');
  check('確認 1/15 出貨', 'pending');
  check('請工廠確認 1/15 出貨', 'pending');
  check('Buyer confirms shipment on 7/3.', 'pending');
  check('工廠確認 1/15 出貨嗎？', 'pending');
  check('Factory: We will confirm shipment on March 6.', 'pending');
  check('Factory: We cannot confirm shipment on March 6.', 'pending');
  check('工廠尚未確認 1/15 出貨', 'pending');
  check('工廠通知\n確認 1/15 出貨', 'pending');
  check('From: Buyer\nPlease ship on 6/8.\nFrom: Supplier\nWill check.', 'pending');
});
test('other milestones do not constitute bulk shipping', () => {
  for (const phrase of ['樣品出貨', '驗貨', '完成維修', '交給貨代', '開船', '到港', '到貨', '部分出貨']) check('工廠確認 1/15 ' + phrase, 'pending');
  for (const phrase of ['sample shipment','QC', 'repair shipment', 'freight handoff','vessel sailing','arrival','delivery','partial shipment']) check('Factory confirms ' + phrase + ' on June 3.', 'pending');
});
test('empty input and repeat runs are deterministic', () => {
  check('', 'pending');
  assert.equal(analyze(null).date, '');
  const before = analyze(samples[0].text);
  analyze(samples[1].text);
  assert.deepEqual(analyze(samples[0].text), before);
});
test('plain browser script works without Node or network APIs', () => {
  const browser = {};
  vm.runInNewContext(fs.readFileSync(require.resolve('./promises.js'), 'utf8'), browser);
  assert.equal(browser.VisitPromises.analyze('工廠確認 1/15 出貨').date, '1/15');
});

test('identifier, report and approval dates are not ship dates', () => {
  check('PO: 03-10 工廠確認出貨', 'pending');
  check('SKU: 2027-05-15 Factory confirms shipment', 'pending');
  check('工廠將於 3/18 確認大貨出貨日期。', 'pending');
  check('Factory confirmed on May 3 that it will ship.', 'pending');
  check('Factory reports the buyer confirmed shipment on 7/18.', 'pending');
  check('工廠表示客戶確認 4/17 出貨。', 'pending');
  check('SKU A3, B5\nFactory confirms shipment on May 3.', 'pending');
});
test('line-wrapped dependencies and approval language', () => {
  check('From: Factory\nIf artwork is approved,\nwe confirm shipment on May 2.', 'conditional');
  check('工廠確認包裝後，3/21 出貨', 'conditional');
  check('工廠確認 3/15 出貨，但要等包裝。', 'conditional');
});

test('an explicit old-to-new revision names one replacement', () => {
  check('廠方確認出貨日由 3/8 改為 3/11。', 'confirmed', '3/11');
  check('Factory: Shipment rescheduled from May 7 to May 10.', 'confirmed', 'May 10');
  check('工廠確認 2/12 或 2/14 出貨。', 'pending');
});

test('bare style codes preserve case, leading zeros and hyphens', () => {
  for (const sku of ['VX004', 'DF057', 'KL-14']) {
    const result = check('工廠確認' + sku + '大貨 1/8 出貨。', 'confirmed', '1/8');
    assert.equal(result.sku, sku);
    assert.equal(result.batch, '');
  }
  const pair = check('FX805 批號: BZ034 PO: DK-12\nFactory confirms FX805 will ship on May 5.', 'confirmed', 'May 5');
  assert.equal(pair.sku, 'FX805');
  assert.equal(pair.batch, 'BZ034');
  assert.equal(check('PO-14 FY-24 工廠確認 1/8 出貨。', 'confirmed', '1/8').sku, '');
  assert.equal(check('AB3333 ABC-12 YZ832Q 2028', 'pending').sku, '');
});
test('multiple styles fail closed even across sentences and SKU labels', () => {
  for (const header of ['VX004 / DF057', 'VX004、KL-14', 'SKU: VX004\nKL-14', 'VX004 與 DF057']) {
    const result = check(header + '\n工廠確認 2/9 出貨。', 'pending');
    assert.equal(result.sku, '');
    assert.match(result.reasonEn, /Multiple/);
  }
});
test('revised sample and buyer approval retain the entire source as evidence', () => {
  const text = '工廠表示，XF035 週四會寄修正樣，大貨日期等客人核樣。';
  const result = check(text, 'pending');
  assert.equal(result.sku, 'XF035');
  assert.equal(result.evidence, text);
  assert.equal(result.events[0].action, 'excluded');
  assert.equal(result.events[0].source, text);
  assert.equal(result.events[0].date, '');
  check('工廠確認 XF035 修正樣 1/21 出貨。', 'pending');
});
test('actual dispatch dates stay on original events and never populate commitment date', () => {
  for (const [text, sku, date] of [
    ['工廠確認 XV054 本批 2/3 已出貨。', 'XV054', '2/3'],
    ['廠方表示 CK002 大貨已在 4月2日 寄出。', 'CK002', '4月2日'],
    ['Factory: LK-14 dispatched on March 7.', 'LK-14', 'March 7']
  ]) {
    const result = check(text, 'shipped');
    assert.equal(result.sku, sku);
    assert.equal(result.events[0].date, date);
    assert.equal(result.events[0].action, 'shipped');
    assert.equal(result.evidence, text);
  }
});
