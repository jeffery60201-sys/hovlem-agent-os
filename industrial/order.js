/* Fictional, read-only PO preflight. Monetary inputs are integer cents. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.OrderCase = factory();
})(globalThis, function () {
  'use strict';

  function sample(i = 0) {
    if (![0, 1, 2].includes(i)) throw new RangeError('請選擇案例 0、1 或 2');
    const lines = [
      { sku: 'P-20', revision: 'B', qty: 300, unit: 'EA', priceCents: 520 },
      { sku: 'P-21', revision: 'A', qty: 200, unit: 'EA', priceCents: 490 }
    ];
    const poLines = lines.map(line => ({ ...line }));
    if (i === 1) {
      poLines[0].qty = 320;
      poLines[1].qty = 180;
    }
    return {
      quote: { id: 'Q-218', approved: true, currency: 'USD', lines, totalCents: 254000 },
      po: { id: 'PO-782', quoteId: 'Q-218', currency: 'USD', lines: poLines,
        totalCents: i === 1 ? 254600 : 254000 },
      // In a real deployment scope this index to one customer and tenant.
      imported: i === 2 ? ['PO-781', 'PO-782'] : ['PO-781']
    };
  }

  const str = x => typeof x === 'string' && x.trim() ? x.trim() : null;
  const unknown = new Set(['?', '—', '-', 'TBD', 'N/A', 'UNKNOWN', '待確認', '未知']);
  function norm(x) {
    const key = str(x)?.toUpperCase() ?? null;
    return unknown.has(key) ? null : key;
  }
  const positive = x => Number.isSafeInteger(x) && x > 0 ? x : null;
  const missing = '待確認';
  function money(cents, currency) {
    if (!positive(cents)) return missing;
    const prefix = currency === 'USD' ? 'US$' : (currency || '幣別待確認') + ' ';
    return prefix + Math.floor(cents / 100).toLocaleString('en-US') + '.' +
      String(cents % 100).padStart(2, '0');
  }

  function evaluate(input) {
    const quote = input?.quote ?? {};
    const po = input?.po ?? {};
    const imported = input?.imported;
    const rows = [];
    const holds = [];
    const gaps = [];
    function row(label, a, b, decision, level, issue) {
      rows.push([label, String(a ?? missing), String(b ?? missing), decision]);
      if (level === 'hold') holds.push(issue || label);
      if (level === 'missing') gaps.push(label);
    }
    function compare(label, a, b, formatA = String, formatB = formatA) {
      const left = a == null ? null : formatA(a);
      const right = b == null ? null : formatB(b);
      if (a == null || b == null) row(label, left, right, missing, 'missing');
      else if (a !== b) row(label, left, right, '不符', 'hold');
      else row(label, left, right, '相符');
    }

    const qid = norm(quote.id);
    const pid = norm(po.id);
    const historyKnown = Array.isArray(imported) && imported.every(id => norm(id));
    const duplicate = Boolean(pid && Array.isArray(imported) && imported.some(id => norm(id) === pid));
    if (duplicate) row('訂單防重', '同一客戶', pid, '已匯入', 'hold');
    else if (!pid || !historyKnown) row('訂單防重', '同一客戶', pid, missing, 'missing');
    else row('訂單防重', '同一客戶', pid, '未重複');
    compare('引用報價', qid, norm(po.quoteId));
    if (quote.approved === false) row('核准狀態', '未核准', '—', '暫停', 'hold');
    else if (quote.approved !== true) row('核准狀態', null, '—', missing, 'missing');
    else row('核准狀態', '已核准', '—', '通過');
    const qc = norm(quote.currency);
    const pc = norm(po.currency);
    compare('幣別', qc, pc);

    // Match by part number, never by the position of the row or aggregate quantity.
    function index(lines) {
      const bySku = new Map();
      let incomplete = !Array.isArray(lines) || !lines.length;
      let repeated = false;
      if (Array.isArray(lines)) for (const line of lines) {
        const sku = norm(line?.sku);
        if (!sku) incomplete = true;
        else if (bySku.has(sku)) repeated = true;
        else bySku.set(sku, line);
      }
      return { bySku, incomplete, repeated, valid: !incomplete && !repeated };
    }
    const q = index(quote.lines);
    const p = index(po.lines);
    if (!q.valid || !p.valid) {
      const describe = x => x.repeated ? '重複料號' : x.incomplete ? missing : '完整';
      const repeated = q.repeated || p.repeated;
      row('料號明細', describe(q), describe(p), repeated ? '需拆行核實' : missing,
        repeated ? 'hold' : 'missing');
    }
    const skus = new Set([...q.bySku.keys(), ...p.bySku.keys()]);
    const qtyDiffs = [];
    for (const sku of skus) {
      const a = q.bySku.get(sku);
      const b = p.bySku.get(sku);
      if (!a || !b) {
        const unknown = (!a && q.incomplete) || (!b && p.incomplete);
        row('料號', a ? sku : q.incomplete ? null : '未列', b ? sku : p.incomplete ? null : '未列',
          unknown ? missing : '漏列或多列', unknown ? 'missing' : 'hold');
        continue;
      }
      compare(sku + ' 版次', norm(a.revision), norm(b.revision), x => 'Rev ' + x);
      compare(sku + ' 單位', norm(a.unit), norm(b.unit), x => x === 'EA' ? '件 (EA)' : x);
      const aq = positive(a.qty);
      const bq = positive(b.qty);
      compare(sku + ' 數量', aq, bq);
      if (aq && bq && aq !== bq) qtyDiffs.push(sku + (bq > aq ? ' 多 ' : ' 少 ') + Math.abs(bq - aq));
      compare(sku + ' 單價', positive(a.priceCents), positive(b.priceCents),
        x => money(x, qc), x => money(x, pc));
    }
    function sum(indexed, isMoney) {
      if (!indexed.valid) return null;
      let total = 0;
      const units = new Set();
      for (const line of indexed.bySku.values()) {
        if (!positive(line.qty) || !norm(line.unit)) return null;
        units.add(norm(line.unit));
        if (isMoney && !positive(line.priceCents)) return null;
        total += isMoney ? line.qty * line.priceCents : line.qty;
      }
      if (!isMoney && units.size !== 1) return null;
      return positive(total);
    }
    const qQty = sum(q, false);
    const pQty = sum(p, false);
    compare('總數量', qQty, pQty);
    const qCost = sum(q, true);
    const pCost = sum(p, true);
    compare('明細試算', qCost, pCost, x => money(x, qc), x => money(x, pc));
    const qTotal = positive(quote.totalCents);
    const pTotal = positive(po.totalCents);
    compare('文件總價', qTotal, pTotal, x => money(x, qc), x => money(x, pc));
    const badQ = qCost && qTotal && qCost !== qTotal;
    const badP = pCost && pTotal && pCost !== pTotal;
    if (badQ || badP) row('加總驗算', badQ ? '總價錯誤' : qTotal && qCost ? '正確' : null,
      badP ? '總價錯誤' : pTotal && pCost ? '正確' : null, '需更正', 'hold');

    const result = (status, title, reason, action) => ({ status, title, reason, action, rows });
    if (duplicate) return result('hold', '同一張 PO 已匯入',
      '此客戶的匯入紀錄已有 ' + pid.slice(0, 26) + '，再次建單可能造成重複排產。',
      '暫停建單，先查原訂單。若為客戶改單，請走變更審核流程。');
    if (qtyDiffs.length && qQty && qQty === pQty) return result('hold', '總量相同，分項有誤',
      '總量均為 ' + qQty + '，但 ' + qtyDiffs.slice(0, 2).join('、').slice(0, 34) + '。請按料號核對。',
      '請業務向客戶確認各料號數量。收到更正 PO 或重簽報價後，再核對總價。');
    if (holds.length) return result('hold', '訂單需更正',
      '發現差異或未完成核准，請核對「' + holds[0].slice(0, 30) + '」。',
      '暫停建單，請業務核實標示項目，補齊資料並取得正確版本後重新核對。');
    if (gaps.length) return result('missing', '資料待確認',
      '「' + gaps[0].slice(0, 30) + '」等資料無法核實，不能視為相符。',
      '請補齊原始文件及匯入紀錄，確認待查欄位後重新核對。');
    return result('review', '核對相符，待人工覆核',
      '料號、版次、單位、數量、幣別與金額相符，未發現重複匯入。',
      '請覆核人回看原單及交期並簽核。本示範不會寫入 ERP。');
  }

  return { get: (i = 0) => evaluate(sample(i)), sample, evaluate };
});