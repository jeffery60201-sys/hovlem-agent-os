// SPDX-License-Identifier: MIT
// A single fictional PO. Browser roles and inventory exist in memory only.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.HovlemFlow = factory();
})(typeof window === 'object' ? window : globalThis, function () {
  'use strict';

  const original = [
    { sku: 'P-20', qty: '300', unitCents: 520 },
    { sku: 'P-21', qty: '200', unitCents: 490 }
  ];
  const copyRows = rows => rows.map(row => ({ ...row }));

  function create() {
    return {
      actor: 'Jamie', status: 'draft', rows: copyRows(original),
      stock: { 'P-20': 1000, 'P-21': 800 },
      log: ['Jamie 載入 PO-782 範例明細。'], error: '', notice: ''
    };
  }

  // Match the order API's positive whole-piece limit. Never round an entry.
  function quantity(value) {
    if (typeof value !== 'number' && typeof value !== 'string') return null;
    const raw = String(value).trim();
    return /^[1-9]\d{0,6}$/.test(raw) && Number(raw) <= 1000000 ? Number(raw) : null;
  }

  function total(state) {
    let cents = 0;
    for (const row of state.rows) {
      const qty = quantity(row.qty);
      if (qty === null || !Number.isSafeInteger(row.unitCents) || row.unitCents < 1) return null;
      cents += row.unitCents * qty;
    }
    return Number.isSafeInteger(cents) ? cents : null;
  }

  function issues(state) {
    const problems = [];
    if (state.rows.length !== original.length) return ['PO-782 應有兩筆明細，請核對料號。'];
    for (const line of original) {
      const row = state.rows.find(item => item.sku === line.sku);
      if (!row) {
        problems.push('缺少 ' + line.sku + '，請核對料號。');
        continue;
      }
      const qty = quantity(row.qty);
      if (qty === null) problems.push(line.sku + ' 請輸入 1 至 1,000,000 的整數件數。');
      else if (qty !== Number(line.qty)) problems.push(line.sku + ' 原單為 ' + line.qty + ' 件，請修正數量。');
      if (row.unitCents !== line.unitCents) problems.push(line.sku + ' 單價與原單不符。');
    }
    const cents = total(state);
    if (cents !== null && cents !== 254000) problems.push('明細合計與原單 US$2,540.00 不符。');
    return problems;
  }

  function run(state, action) {
    if (action?.type === 'reset') return create();
    const next = {
      ...state, rows: copyRows(state.rows), stock: { ...state.stock },
      log: [...state.log], error: '', notice: ''
    };
    const fail = error => ({ ...next, error });
    function record(status, text, notice) {
      next.log.push(next.actor + ' ' + text);
      return { ...next, status, notice };
    }

    switch (action?.type) {
      case 'switch':
        if (!['Jamie', 'Morgan'].includes(action.actor)) return fail('請選擇 Jamie 或 Morgan。');
        next.actor = action.actor;
        return next;

      case 'edit': {
        if (state.status !== 'draft' || state.actor !== 'Jamie') return fail('僅 Jamie 可修改草稿。');
        const row = next.rows.find(item => item.sku === action.sku);
        if (!row || typeof action.qty !== 'string') return fail('請核對料號和件數。');
        row.qty = action.qty;
        return next;
      }

      case 'submit': {
        if (state.status !== 'draft') return fail('PO-782 已送審，無須重複建單。');
        if (state.actor !== 'Jamie') return fail('請切換為 Jamie 送審。');
        const problems = issues(state);
        if (problems.length) return fail(problems[0]);
        return record('pending', '送出 PO-782，合計 US$2,540.00。', '已送審，請切換為 Morgan 覆核。');
      }

      case 'approve':
      case 'reject':
        if (state.status !== 'pending') return fail('只能覆核待審訂單。');
        if (state.actor !== 'Morgan') return fail('建單人不能自行覆核，請切換為 Morgan。');
        if (action.type === 'reject') {
          return record('draft', '退回 PO-782。', '已退回，請切換為 Jamie 確認明細後重新送審。');
        }
        if (issues(state).length) return fail('明細與原單不符，請退回確認。');
        return record('approved', '核准 PO-782。', '已核准，請將訂單送到模擬 ERP。');

      case 'sync':
        if (state.actor !== 'Morgan') return fail('請切換為 Morgan 傳送訂單。');
        if (state.status === 'synced') return { ...next, notice: 'PO-782 已同步，庫存維持不變。' };
        if (state.status !== 'approved') return fail('請先核准訂單。');
        if (issues(state).length) return fail('明細已改變，停止同步。');
        // Check every line before deducting any stock.
        for (const { sku, qty } of next.rows) {
          if (!Number.isSafeInteger(next.stock[sku]) || next.stock[sku] < Number(qty)) {
            return fail(sku + ' 庫存不足，整張訂單均未扣庫。');
          }
        }
        for (const { sku, qty } of next.rows) next.stock[sku] -= Number(qty);
        return record('synced', '將 PO-782 送入模擬 ERP。', '同步完成，兩筆庫存均已扣減。');

      default:
        return fail('請選擇有效操作。');
    }
  }

  // Only Q-218 and Q-219 are loaded in this static exercise.
  function quote(value, rev) {
    const unavailable = message => ({ unitCents: null, totalCents: null, message });
    const qty = quantity(value);
    if (qty === null) return unavailable('請輸入正整數件數。');
    if (rev !== 'B') return unavailable('兩筆報價僅適用於 P-20 B 版。版次不同，請重新詢價。');
    if (qty < 300 || qty > 500) return unavailable('超出 300 至 500 件的歷史範圍，請重新詢價。');
    const unitCents = Math.round((520 * (500 - qty) + 500 * (qty - 300)) / 200);
    const message = qty === 300 || qty === 500
      ? '同規格、同數量的歷史單價，來源為 ' + (qty === 300 ? 'Q-218' : 'Q-219') + '。'
      : '依 Q-218 與 Q-219 的單價線性內插，實際級距價格仍須向工廠確認。';
    return { unitCents, totalCents: qty * unitCents, message };
  }

  return { create, run, total, issues, quote };
});
