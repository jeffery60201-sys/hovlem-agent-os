// SPDX-License-Identifier: MIT
// Compare structured fields for a plate with one centered through hole.
// Drawing transcription and engineering approval remain human tasks.
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.DrawingCase = factory();
})(globalThis, function () {
  'use strict';
  const baseline = Object.freeze({
    part: 'P-20', revision: 'A', material: '6061-T6',
    length: 80, width: 50, thickness: 8, hole: 10, tolerance: 0.1, quantity: 500
  });
  const revised = Object.freeze({ ...baseline, revision: 'B', hole: 12, tolerance: 0.05 });
  const samples = Object.freeze([
    Object.freeze({ ...baseline }), revised, Object.freeze({ ...revised, material: null })
  ]);
  const fields = [
    ['圖號', ['part']], ['版次', ['revision']], ['材質', ['material']],
    ['外形尺寸', ['length', 'width', 'thickness']], ['中心通孔', ['hole']],
    ['孔徑公差', ['tolerance']], ['數量', ['quantity']]
  ];
  function valid(key, value) {
    if (['part', 'revision', 'material'].includes(key)) {
      return typeof value === 'string' && value.trim() !== '' && value.length <= 80;
    }
    if (key === 'quantity') return Number.isSafeInteger(value) && value > 0;
    return Number.isFinite(value) && value > 0;
  }
  function read(spec, key) {
    if (!spec || typeof spec !== 'object' || !Object.hasOwn(spec, key)) return undefined;
    const value = spec[key];
    return typeof value === 'string' ? value.trim() : value;
  }
  function display(spec, keys) {
    const values = keys.map(k => read(spec, k));
    if (values.some(v => v == null || v === '')) return '未提供';
    if (!keys.every((k, i) => valid(k, values[i]))) return '格式異常';
    const value = values[0];
    if (keys.length > 1) return values.join(' × ') + ' mm';
    if (keys[0] === 'quantity') return value + ' 件';
    if (keys[0] === 'hole' || keys[0] === 'tolerance') {
      // Never hide a finer precision change behind two-decimal rounding.
      const number = Number(value.toFixed(2)) === value ? value.toFixed(2) : String(value);
      return (keys[0] === 'hole' ? 'Ø' : '±') + number + ' mm';
    }
    return value;
  }
  function evaluate(oldSpec, newSpec) {
    const missing = [], changes = [];
    const rows = fields.map(([label, keys]) => {
      const incomplete = keys.some(k => !valid(k, read(oldSpec, k)) || !valid(k, read(newSpec, k)));
      const changed = keys.some(k => read(oldSpec, k) !== read(newSpec, k));
      if (incomplete) missing.push(label);
      else if (changed) changes.push(label);
      return [label, display(oldSpec, keys), display(newSpec, keys),
        incomplete ? '待補正' : changed ? '有變更' : '相同'];
    });
    if (missing.length) return {
      status: 'missing', title: '資料待補，先暫停引用',
      reason: missing.join('、') + '缺漏或格式異常，無法確認報價條件是否一致。',
      action: '請向圖面提供者確認標示為「待補正」的欄位。補齊後重新比對，不從舊版自動帶入。', rows
    };
    if (changes.length) return {
      status: 'hold', title: '條件變更，暫停引用舊價',
      reason: changes.join('、') + '與歷史資料不同。舊報價只供查閱。',
      action: '請工程人員確認規格及加工、檢驗需求，再由採購按本次條件重新詢價。', rows
    };
    const example = Object.keys(baseline).every(k => read(oldSpec, k) === baseline[k]);
    return {
      status: 'review', title: '條件相符，送人工覆核',
      reason: '圖號、版次、規格及數量均相同。' + (example ? '歷史單價 US$4.80 僅供參考。' : '可引用歷史資料供覆核。'),
      action: '請確認報價效期、交期及交易條件。人工核准前不對外承諾價格。', rows
    };
  }
  function get(i) {
    if (!Number.isInteger(i) || i < 0 || i >= samples.length) throw new RangeError('案例編號須為 0、1 或 2');
    return evaluate(baseline, samples[i]);
  }
  return Object.freeze({ get, evaluate, baseline, samples });
});
