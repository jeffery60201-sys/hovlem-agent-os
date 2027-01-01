'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const model = require('./model.js');

const cases = {
  quality: ['外殼刮傷', '樣品 LED 不亮', 'Uneven paint finish', 'LEDs flicker'],
  packaging: ['外箱標籤漏貼', '紙箱受潮', 'Unreadable barcode', 'Carton labels damaged'],
  delivery: ['出貨日延後三天', '庫存不足', 'Shipment delayed', 'Low inventory levels'],
  process: ['產線未依 SOP 作業', '來料檢驗紀錄漏填', 'Equipment maintenance overdue', 'Missing QC records'],
  review: ['', '   ', '1234', '今天午餐吃什麼', 'Today is a sunny day',
    '外箱破損，出貨延遲', 'Wrong labels and shipment delayed']
};

const browser = {};
vm.runInNewContext(fs.readFileSync(require.resolve('./model.js'), 'utf8'), browser);
assert.equal(model.meta.trainingCount, 208);
for (const category of Object.keys(cases)) {
  if (category !== 'review') assert.equal(model.meta.perCategory[category], 52);
  for (const text of cases[category]) {
    const result = model.classify(text);
    assert.equal(result.category, category, text);
    assert.deepEqual(Object.keys(result).sort(), ['category', 'score', 'terms']);
    assert.ok(Number.isFinite(result.score) && result.score >= 0 && result.score <= 1);
    assert.ok(Array.isArray(result.terms));
    if (category !== 'review') assert.ok(result.terms.length > 0);
    for (const term of result.terms) assert.ok(term && text.includes(term), term);
    assert.equal(JSON.stringify(browser.VisitModel.classify(text)), JSON.stringify(result));
  }
}
console.log('VisitModel passed ' + Object.values(cases).flat().length + ' cases in CommonJS and browser contexts.');
