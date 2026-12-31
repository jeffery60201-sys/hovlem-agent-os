// SPDX-License-Identifier: MIT
(function () {
'use strict';

// Deliberately synthetic fixtures. The server chooses which tenant receives a copy.
const documents = [
  { id: 'QC-14', title: 'QC-14 · P-20 Rev B · 尺寸檢驗',
    text: '§3.1 P-20 B 版中心通孔直徑 12.00 ±0.05 mm，孔徑允收範圍為 11.95 至 12.05 mm。超差時先保留讀值，再交品保複測。\n' +
      '§3.2 P-20 B 版厚度為 8.00 ±0.10 mm，允收範圍 7.90 至 8.10 mm。缺值須補測。' },
  { id: 'SO-02', title: 'SO-02 · Rev C · 訂單管理',
    text: '§4.2 同一買方的重複 PO 不得再次匯入。核對訂單編號與版次，改版後請業務確認各料號數量與單價。\n' +
      '§4.3 交期變更時，由業務取得買家書面確認後重新覆核。' },
  { id: 'WI-03', title: 'WI-03 · Receiving inspection',
    text: '§2.1 Inspect the shipping label and packing slip before receiving cartons. Record visible damage before acceptance.\n' +
      '§2.2 Quarantine damaged cartons and notify the receiving supervisor.' }
];
const sampleRequest = { sku:'P-20', revision:'B', material:'6061-T6', qty:300, hole:12, tolerance:0.05 };
const history = [
  { ...sampleRequest, id:'Q-210', qty:100, price:5.70 },
  { ...sampleRequest, id:'Q-218', qty:300, price:5.20 },
  { ...sampleRequest, id:'Q-219', qty:500, price:5.00 },
  { ...sampleRequest, id:'Q-184', revision:'A', hole:10, tolerance:0.10, qty:500, price:4.80 },
  { ...sampleRequest, id:'Q-220', sku:'P-21', revision:'A', hole:8, qty:200, price:4.90 }
];

if (typeof module === 'object' && module.exports) module.exports = { documents, history, sampleRequest };
else globalThis.HovlemDocuments = Object.freeze(documents.map(doc => Object.freeze(doc)));
})();
