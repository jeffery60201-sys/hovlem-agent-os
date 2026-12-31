'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { get, sample, evaluate } = require('./order.js');
const row = (result, field) => result.rows.find(r => r[0] === field);

test('Q-218 / PO-782 全符的最高狀態僅是待人工覆核', () => {
  const out = get(0);
  assert.equal(out.status, 'review');
  assert.match(out.title, /人工覆核/);
  assert.equal(row(out, '引用報價')[1], 'Q-218');
  assert.equal(row(out, '訂單防重')[2], 'PO-782');
  assert.deepEqual(row(out, '文件總價').slice(1), ['US$2,540.00', 'US$2,540.00', '相符']);
  for (const result of [out, get(1), get(2)]) {
    assert.ok(result.reason.length < 70 && result.action.length < 70);
    assert.ok(result.rows.every(r => r.length === 4 && r.every(x => typeof x === 'string')));
  }
});

test('總數 500 相同仍攔截分項 320 / 180，試算金額 US$2,546', () => {
  const out = get(1);
  assert.equal(out.status, 'hold');
  assert.deepEqual(row(out, '總數量').slice(1), ['500', '500', '相符']);
  assert.deepEqual(row(out, 'P-20 數量').slice(1), ['300', '320', '不符']);
  assert.deepEqual(row(out, 'P-21 數量').slice(1), ['200', '180', '不符']);
  assert.equal(row(out, '明細試算')[2], 'US$2,546.00');
});

test('即使總價也相同，分項數量不同就攔截', () => {
  const data = sample(1);
  for (const doc of [data.quote, data.po]) {
    doc.lines[1].priceCents = 520;
    doc.totalCents = 260000;
  }
  const out = evaluate(data);
  assert.equal(row(out, '明細試算')[3], '相符');
  assert.equal(out.status, 'hold');
});

test('重複訂單以同客戶匯入清單攔截，也處理首尾空白和大小寫', () => {
  const data = sample(2);
  data.po.id = ' po-782 ';
  assert.equal(get(2).status, 'hold');
  assert.equal(row(evaluate(data), '訂單防重')[3], '已匯入');
  assert.match(evaluate(data).action, /變更審核/);
});

test('依料號配對，不依列順序，原始資料保持不變', () => {
  const data = sample(0);
  data.po.lines.reverse();
  const original = JSON.stringify(data);
  assert.equal(evaluate(data).status, 'review');
  assert.equal(JSON.stringify(data), original);
});

test('版次、單位、幣別、單價、引用報價或核准狀態有差異就攔截', () => {
  for (const change of [
    d => { d.po.lines[0].revision = 'C'; },
    d => { d.po.lines[1].unit = 'BOX'; },
    d => { d.po.currency = 'EUR'; },
    d => { d.po.lines[0].priceCents = 521; },
    d => { d.po.quoteId = 'Q-217'; },
    d => { d.quote.approved = false; }
  ]) {
    const data = sample(0);
    change(data);
    assert.equal(evaluate(data).status, 'hold');
  }
});

test('兩份文件寫同一個錯誤總價仍需核對各自明細', () => {
  const data = sample(0);
  data.po.totalCents = data.quote.totalCents = 254001;
  const out = evaluate(data);
  assert.equal(out.status, 'hold');
  assert.deepEqual(row(out, '加總驗算').slice(1, 3), ['總價錯誤', '總價錯誤']);
});

test('缺欄、不明單位、無匯入清單或非法數字不自動推定相符', () => {
  for (const change of [
    d => { delete d.po.lines[1].revision; },
    d => { d.po.lines[0].unit = 'TBD'; },
    d => { d.po.lines[0].qty = ''; },
    d => { d.po.lines[0].priceCents = 520.5; },
    d => { d.po.currency = '未知'; },
    d => { delete d.imported; },
    d => { delete d.quote.approved; },
    d => { d.po.lines = []; },
    d => { d.po.totalCents = null; }
  ]) {
    const data = sample(0);
    change(data);
    const out = evaluate(data);
    assert.equal(out.status, 'missing');
    assert.ok(out.rows.some(r => r[3] === '待確認'));
  }
  assert.equal(evaluate().status, 'missing');
});

test('重複料號與多列或漏列不得依整體金額合併', () => {
  const data = sample(0);
  data.po.lines[1].sku = 'P-20';
  assert.equal(evaluate(data).status, 'hold');
  data.po.lines[1].sku = 'P-22';
  assert.equal(evaluate(data).status, 'hold');
  data.po.lines.pop();
  assert.equal(evaluate(data).status, 'hold');
});

test('多重問題會優先攔截重複匯入，仍留下待補欄位', () => {
  const data = sample(2);
  delete data.po.currency;
  const out = evaluate(data);
  assert.equal(out.status, 'hold');
  assert.match(out.title, /已匯入/);
  assert.equal(row(out, '幣別')[3], '待確認');
});