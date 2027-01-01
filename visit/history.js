(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.VisitHistory = factory();
})(globalThis, function () {
  'use strict';

  const schema = 'visit-history-v1';
  const maxBytes = 2 * 1024 * 1024;
  const categories = ['quality', 'packaging', 'delivery', 'process', 'review'];
  const snapshotKeys = ['supplier', 'visitId', 'date', 'asOf', 'items'];
  const itemKeys = ['id', 'category', 'state', 'priority', 'due', 'closedOn'];
  const fields = ['visits', 'pending', 'excluded', 'open', 'overdue', 'highOpen',
    'due', 'done', 'onTime', 'newVisits', 'closedWeek'];

  function check(ok, message) {
    if (!ok) throw new Error(message);
  }

  function record(value, keys) {
    check(value && typeof value === 'object' && !Array.isArray(value), 'Expected a record');
    if (keys) check(Object.keys(value).length === keys.length &&
      keys.every(key => Object.prototype.hasOwnProperty.call(value, key)), 'Unexpected or missing field');
  }

  function label(value, max, identifier = false) {
    check(typeof value === 'string' && value.length <= max && value.trim() &&
      !/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069<>]/u.test(value),
    'Invalid supplier or ID');
    const result = value.trim();
    if (identifier) check(/^[\p{L}\p{N}_.-]+$/u.test(result), 'Invalid ID');
    return result;
  }

  function day(value) {
    check(typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
      !value.startsWith('0000') && Number.isFinite(Date.parse(value)) &&
      new Date(value).toISOString().slice(0, 10) === value, 'Invalid calendar date');
    return value;
  }

  function snapshot(board, supplier, visitId, strict) {
    record(board, strict && snapshotKeys);
    const date = day(board.date);
    const asOf = day(board.asOf);
    check(asOf >= date, 'Snapshot precedes visit');
    check(Array.isArray(board.items) && board.items.length > 0 && board.items.length <= 500,
      'Expected 1–500 findings');
    const seen = new Set();
    const items = Array.from(board.items, item => {
      record(item, strict && itemKeys);
      const id = label(item.id, 32, true);
      check(!seen.has(id), 'Duplicate finding ID');
      seen.add(id);
      const { category = '', state, priority = '', due = '', closedOn = '' } = item;
      check(['pending', 'open', 'closed', 'excluded'].includes(state), 'Invalid state');
      const reviewed = state === 'open' || state === 'closed';
      check((!reviewed && category === '') || categories.includes(category), 'Invalid category');
      check((!reviewed && priority === '') || ['high', 'normal'].includes(priority), 'Invalid priority');
      check((!reviewed && due === '') || day(due) >= date, 'Due date precedes visit');
      check(state === 'closed' ? day(closedOn) >= date && closedOn <= asOf : closedOn === '',
        'Invalid closure date');
      return { id, category, state, priority, due, closedOn };
    });
    return { supplier: label(supplier, 80), visitId: label(visitId, 48, true), date, asOf, items };
  }

  function capture(board, supplier, visitId) {
    return snapshot(board, supplier, visitId, false);
  }

  function guardSize(text) {
    check(typeof text === 'string' && text.length <= maxBytes &&
      new TextEncoder().encode(text).length <= maxBytes, 'Expected history JSON up to 2 MiB');
  }

  function visitKey(s) {
    return JSON.stringify([s.supplier, s.visitId]);
  }

  // Rebuild every snapshot. History never carries source notes, names of staff or attachments.
  function validate(history) {
    check(Array.isArray(history) && history.length <= 2000, 'Expected at most 2,000 snapshots');
    const visits = new Map();
    const snapshots = Array.from(history, s => {
      record(s, snapshotKeys);
      const clean = snapshot(s, s.supplier, s.visitId, true);
      const key = visitKey(clean);
      if (!visits.has(key)) visits.set(key, { date: clean.date, days: new Set() });
      const visit = visits.get(key);
      check(visit.date === clean.date, 'Visit date changed');
      check(!visit.days.has(clean.asOf), 'Duplicate snapshot');
      visit.days.add(clean.asOf);
      return clean;
    });
    const json = JSON.stringify({ schema, snapshots });
    guardSize(json);
    return { snapshots, json };
  }

  function upsert(history, value) {
    const rows = validate(history).snapshots;
    const [next] = validate([value]).snapshots;
    const index = rows.findIndex(s => visitKey(s) === visitKey(next) && s.asOf === next.asOf);
    if (index < 0) rows.push(next);
    else {
      check(rows[index].date === next.date, 'Visit date changed');
      rows[index] = next;
    }
    return validate(rows).snapshots;
  }

  function serialize(history) {
    return validate(history).json;
  }

  function restore(text) {
    guardSize(text);
    const data = JSON.parse(text);
    record(data, ['schema', 'snapshots']);
    check(data.schema === schema, 'Unsupported history schema');
    return validate(data.snapshots).snapshots;
  }

  function counts() {
    return Object.fromEntries(fields.map(key => [key, 0]));
  }

  function rates(row) {
    row.score = row.due ? Math.round(100 * row.onTime / row.due) : null;
    row.completion = row.due ? Math.round(100 * row.done / row.due) : null;
  }

  function compare(a, b) {
    return a < b ? -1 : a > b ? 1 : 0;
  }

  function report(history, endDate) {
    const end = day(endDate);
    check(end >= '0001-01-07', 'Week starts outside supported range');
    const start = new Date(Date.parse(end) - 6 * 86400000).toISOString().slice(0, 10);
    const latest = new Map();
    for (const s of validate(history).snapshots) {
      const key = visitKey(s);
      if (s.asOf <= end && (!latest.has(key) || latest.get(key).asOf < s.asOf)) latest.set(key, s);
    }
    const groups = new Map();
    for (const { supplier, visitId, date, asOf, items } of latest.values()) {
      if (!groups.has(supplier)) groups.set(supplier, {
        supplier, ...counts(), latestAsOf: asOf, topCategory: null, risks: [], byCategory: {}
      });
      const row = groups.get(supplier);
      if (asOf > row.latestAsOf) row.latestAsOf = asOf;
      row.visits++;
      if (date >= start) row.newVisits++;
      for (const { id, category, state, priority, due, closedOn } of items) {
        if (state === 'pending' || state === 'excluded') {
          row[state]++;
          continue;
        }
        if (state === 'open') {
          row.open++;
          row.byCategory[category] = (row.byCategory[category] || 0) + 1;
          if (priority === 'high') row.highOpen++;
          if (due < end) row.overdue++;
          if (priority === 'high' || due <= end) row.risks.push({ supplier, visitId, id, priority, due, category });
        } else if (closedOn >= start) row.closedWeek++;
        if (due <= end) {
          row.due++;
          if (state === 'closed') {
            row.done++;
            if (closedOn <= due) row.onTime++;
          }
        }
      }
    }
    const suppliers = [...groups.values()].sort((a, b) => compare(a.supplier, b.supplier));
    const totals = counts();
    for (const row of suppliers) {
      for (const category of categories) {
        if (row.byCategory[category] > (row.byCategory[row.topCategory] || 0)) row.topCategory = category;
      }
      delete row.byCategory;
      for (const field of fields) totals[field] += row[field];
      rates(row);
    }
    rates(totals);
    return { start, end, suppliers, totals };
  }

  function weekly(history, endDate, english = false) {
    const { start, end, suppliers, totals: t } = report(history, endDate);
    const tr = (zh, en) => english ? en : zh;
    const pct = n => n === null ? tr('無到期項目', 'N/A') : n + '%';
    const risks = suppliers.flatMap(row => row.risks).sort((a, b) =>
      Number(b.due < end) - Number(a.due < end) || compare(a.priority, b.priority) ||
      compare(a.due, b.due) || compare(a.supplier, b.supplier) || compare(a.visitId, b.visitId) || compare(a.id, b.id));
    const backlog = r => tr(
      `列管未結 ${r.open}（逾期 ${r.overdue}、高優先 ${r.highOpen}），待確認 ${r.pending}，排除 ${r.excluded}`,
      `Open ${r.open} (overdue ${r.overdue}, high priority ${r.highOpen}), pending ${r.pending}, excluded ${r.excluded}`);
    const performance = r => tr(
      `到期 ${r.due}，已結案 ${r.done}（${pct(r.completion)}），準時結案 ${r.onTime}（${pct(r.score)}）`,
      `Due ${r.due}, completed ${r.done} (${pct(r.completion)}), on time ${r.onTime} (${pct(r.score)})`);
    const categoryName=key=>english?key:({quality:'品質',packaging:'包裝',process:'製程',delivery:'交期'})[key];
    const lines = [
      tr('供應商訪廠週報', 'Supplier visit report') + ' | ' + start + ' – ' + end,
      tr(`供應商 ${suppliers.length} 家，累計訪廠 ${t.visits} 次，本週新增訪廠 ${t.newVisits} 次、結案 ${t.closedWeek} 件。`,
        `${suppliers.length} suppliers, ${t.visits} visits. This week saw ${t.newVisits} new visits, ${t.closedWeek} closures.`),
      backlog(t), performance(t), '', tr('各供應商', 'By supplier'),
      ...suppliers.map(r => `• ${r.supplier} | ${backlog(r)} | ${performance(r)}`),
      '', tr('優先跟進逾期項目，再確認高優先及今日到期項目的結案時間。若有待確認項目，請先核實範圍。',
        'Escalate overdue findings first. Confirm closure plans for high-priority findings and those due today. Review pending findings.'),
      ...risks.map(r => `• ${r.supplier} / ${r.visitId} / ${r.id} | ${categoryName(r.category)} | ${tr('到期', 'Due')} ${r.due} | ${r.priority === 'high' ? tr('高優先', 'High') : tr('一般', 'Normal')}`),
      ...(risks.length ? [] : [tr('無優先跟進項目。', 'No priority findings.')]),
      '', tr('每次訪廠取截至週末最後一筆紀錄，可能尚未反映後續變動。兩項比率以累計已到期的確認項目為分母，待確認及排除項目不計分。本週結案按實際結案日統計。',
        'Latest snapshot per visit through period end. Updates may be missing. Both rates use all reviewed findings due by period end. Pending and excluded findings receive no credit. Weekly closures use actual closure dates.')
    ];
    return lines.join('\n');
  }

  function demo() {
    const start = '2026-12-20', mid = '2026-12-28', end = '2027-01-02';
    const a = { id: 'F01', category: 'quality', state: 'open', priority: 'high', due: mid };
    const b = { id: 'F02', category: 'packaging', state: 'open', priority: 'normal', due: '2026-12-26' };
    const c = { id: 'F03', category: 'delivery', state: 'open', priority: 'high', due: '2026-12-31' };
    return [
      capture({ date: start, asOf: start, items: [a, b, c] }, 'Demo A', 'V01'),
      capture({ date: start, asOf: end, items: [
        { ...a, state: 'closed', closedOn: mid }, { ...b, state: 'closed', closedOn: '2026-12-30' }, c
      ] }, 'Demo A', 'V01'),
      capture({ date: mid, asOf: end, items: [
        { ...a, due: '2027-01-05', category: 'delivery' }, { id: 'F02', state: 'pending' }
      ] }, 'Demo A', 'V02'),
      capture({ date: mid, asOf: end, items: [
        { ...a, state: 'closed', due: end, closedOn: '2027-01-01' }, { id: 'F02', state: 'excluded' }
      ] }, 'Demo B', 'V01')
    ];
  }

  return { capture, upsert, serialize, restore, report, weekly, demo };
});
