// SPDX-License-Identifier: MIT
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { get, evaluate, baseline, samples } = require('./drawing.js');

test('同版同規格只可送覆核，不直接承諾價格', () => {
  const result = get(0);
  assert.equal(result.status, 'review');
  assert.match(result.reason, /US\$4\.80/);
  assert.match(result.action, /人工核准/);
  assert.ok(result.rows.every(r => r[3] === '相同'));
});

test('新版孔徑與公差變更須重新詢價', () => {
  const result = get(1);
  assert.equal(result.status, 'hold');
  assert.deepEqual(result.rows.filter(r => r[3] === '有變更').map(r => r[0]), ['版次', '中心通孔', '孔徑公差']);
  assert.deepEqual(result.rows[4].slice(1, 3), ['Ø10.00 mm', 'Ø12.00 mm']);
  assert.deepEqual(result.rows[5].slice(1, 3), ['±0.10 mm', '±0.05 mm']);
});

test('新版缺材質優先補件，同時保留孔徑變更紀錄', () => {
  const result = get(2);
  assert.equal(result.status, 'missing');
  assert.deepEqual(result.rows[2], ['材質', '6061-T6', '未提供', '待補正']);
  assert.equal(result.rows[4][3], '有變更');
  assert.equal(samples[2].material, null);
});

test('同版暗改、單改版次或採購數量均不能沿用', () => {
  for (const [k,v] of Object.entries({part:'P-21',revision:'C',material:'7075',length:90,width:43,thickness:9,hole:10.001,tolerance:0.09,quantity:499})) {
    const result = evaluate(baseline, {...baseline,[k]:v});
    assert.equal(result.status, 'hold', k);
    assert.ok(result.rows.some(row => row[1] !== row[2]), k);
  }
});

test('兩邊同時缺值或格式錯誤也不得視為相同', () => {
  for (const key of Object.keys(baseline)) {
    const spec = {...baseline};
    delete spec[key];
    assert.equal(evaluate(spec,spec).status, 'missing', key);
  }
  for (const delta of [{material:'  '},{length:NaN},{hole:Infinity},{width:0},{thickness:-1},{quantity:1.5},{tolerance:'0.10'}]) {
    assert.equal(evaluate(baseline,{...baseline,...delta}).status,'missing');
  }
  assert.equal(evaluate(null,undefined).status,'missing');
});

test('範例索引、輸出長度與資料隔離', () => {
  for (const index of [-1,3,'1',0.1]) assert.throws(() => get(index),RangeError);
  for (const index of [0,1,2]) {
    const result = get(index);
    assert.ok(result.reason.length < 70 && result.action.length < 70);
    assert.ok(result.rows.every(row => row.length === 4 && row.every(s => typeof s === 'string')));
    result.rows.pop();
    assert.equal(get(index).rows.length,7);
  }
});
