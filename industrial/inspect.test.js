'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { readFileSync } = require('node:fs');
const { get, evaluate } = require('./inspect.js');

test('案例 0 在孔徑上限，四個特徵按圖號排序並等待覆核', () => {
  const sample = get(0);
  assert.equal(sample.status, 'review');
  assert.deepEqual(sample.rows, [
    ['01 孔徑', '11.95–12.05', '12.05', '範圍內'],
    ['02 長', '79.80–80.20', '80.00', '範圍內'],
    ['03 寬', '49.80–50.20', '50.00', '範圍內'],
    ['04 厚', '7.90–8.10', '8.00', '範圍內']
  ]);
});

test('案例 1 指出超差方向與精確差額', () => {
  const sample = get(1);
  assert.equal(sample.status, 'hold');
  assert.match(sample.reason, /孔徑超過上限 0\.01 mm/);
  assert.equal(sample.rows[0][3], '超出範圍');
});

test('案例 2、空白和少填的欄位皆不當成零', () => {
  for (const sample of [get(2), evaluate(['  ', '80', '50', '8']), evaluate([]), evaluate(null)]) {
    assert.equal(sample.status, 'missing');
    assert.deepEqual(sample.rows[0].slice(2), ['—', '待補']);
  }
  assert.equal(evaluate(['0', '80', '50', '8']).status, 'hold');
});

test('上下限包含在內，可接受前後空白與多餘尾零', () => {
  assert.equal(evaluate(['11.95', '79.8', '49.80', '7.90']).status, 'review');
  assert.equal(evaluate([' 12.0500 ', '80.20', '50.2', '8.10']).status, 'review');
});

test('精度超過兩位時不得先取整，亦不可由二進位浮點誤判', () => {
  const high = evaluate(['12.05000000000000001', '80', '50', '8']);
  const low = evaluate(['12', '80', '50', '7.8999']);
  assert.equal(high.status, 'hold');
  assert.equal(low.status, 'hold');
  assert.match(low.reason, /04 厚低於下限 0\.0001 mm/);
});

test('負值、科學記號、帶單位文字及非字串輸入需更正', () => {
  for (const value of ['-12', '1.2e1', '12 mm', 'NaN', 'Infinity', '12,05', '<b>12</b>', 12]) {
    const sample = evaluate([value, '80', '50', '8']);
    assert.equal(sample.status, 'missing');
    assert.equal(sample.rows[0][3], '格式有誤');
  }
});

test('已知超差優先，仍須提示待補值及其餘超差項', () => {
  const result = evaluate(['', '80.21', '49.79', 'bad']);
  assert.equal(result.status, 'hold');
  assert.match(result.reason, /2 項超差，另有 2 項待補正/);
  assert.deepEqual(result.rows.map(row => row[3]), ['待補', '超出範圍', '超出範圍', '格式有誤']);
});

test('瀏覽器全域 API 與 CommonJS 產出一致，情境資料互不污染', () => {
  const context = {};
  vm.runInNewContext(readFileSync(require.resolve('./inspect.js'), 'utf8'), context);
  const altered = get(0);
  altered.rows[0][2] = '99';
  for (const i of [0, 1, 2]) {
    const result = context.InspectCase.get(i);
    assert.equal(JSON.stringify(result), JSON.stringify(get(i)));
    assert.ok(result.reason.length < 70 && result.action.length < 70);
  }
  assert.throws(() => get(3), RangeError);
});
