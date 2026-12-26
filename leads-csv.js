// SPDX-License-Identifier: MIT
// Flat buyer lists for spreadsheets. JSON backups retain the full deal history.
(function () {
  'use strict';
  const commonJS = typeof module !== 'undefined' && module.exports;
  const pipeline = commonJS ? require('./pipeline.js') : globalThis.Pipeline;

  const aliases = {
    company: ['company name', 'buyer', 'account', '公司', '公司名稱', '客戶', '客戶名稱', '買家'],
    contact: ['contact name', 'contact person', '聯絡人', '聯繫人', '窗口'],
    market: ['country', 'region', '市場', '國家', '地區'],
    channel: ['contact channel', '管道', '渠道', '聯絡管道'],
    address: ['email', 'e-mail', 'email address', 'handle', '聯絡方式', '信箱', '電子郵件', '帳號'],
    product: ['item', '產品', '商品', '品名', '產品名稱'],
    need: ['needs', 'pain point', '需求', '客戶需求', '痛點'],
    stage: ['status', '階段', '進度', '狀態'],
    next: ['next action', 'next step', '下一步', '下次行動'],
    date: ['follow-up date', 'follow up date', 'next follow-up', '跟進日期', '下次跟進', '追蹤日期'],
    amount: ['amount usd', 'value', 'deal value', '金額', '金額（美元）', '預估金額'],
    notes: ['note', '備註', '紀錄']
  };
  const keys = Object.keys(aliases);
  const label = s => s.trim().toLowerCase().replace(/[\s_-]+/g, ' ');
  const headers = new Map();
  for (const field of keys) {
    for (const name of [field, ...aliases[field]]) headers.set(label(name), field);
  }
  const stages = new Map([
    ['潛在買家','lead'], ['確認需求','qualified'], ['收到詢價','rfq'], ['談判中','negotiating'],
    ['new lead','lead'], ['rfq received','rfq'],
    ['潛在客戶', 'lead'], ['未接觸', 'lead'], ['已聯絡', 'contacted'], ['已接觸', 'contacted'],
    ['已確認需求', 'qualified'], ['已篩選', 'qualified'], ['詢價', 'rfq'], ['已詢價', 'rfq'],
    ['已報價', 'quoted'], ['議價', 'negotiating'], ['洽談中', 'negotiating'],
    ['成交', 'won'], ['已成交', 'won'], ['未成交', 'lost'], ['流失', 'lost']
  ]);
  const channels = new Map([['電子郵件', 'email'], ['信箱', 'email'], ['ig', 'instagram'], ['其他', 'other']]);

  // Prefix risky text even when quoted. Preserve an existing escape on round trip.
  const dangerous = /^'*[\s\p{Cf}]*[=+@\-＝＋＠－]/u;
  function cell(value) {
    if (value == null) return '';
    if (typeof value === 'number') return String(value);
    const text = String(value);
    return '"' + (dangerous.test(text) ? "'" : '') + text.replace(/"/g, '""') + '"';
  }

  function exportRows(deals) {
    const rows = deals.map(deal => keys.map(k => cell(deal[k])).join(','));
    return '\ufeff' + [keys.join(','), ...rows].join('\r\n') + '\r\n';
  }

  function template() {
    return exportRows([{
      company: 'Example Trading', contact: 'Buying team', market: 'US', channel: 'email',
      product: 'LED lantern', need: 'Compare minimum quantities and delivery options',
      stage: 'lead', next: 'Confirm the buying window', notes: 'Fictional example'
    }]);
  }

  function invalid(line, reason) {
    return new Error('Line ' + line + ': ' + reason);
  }

  // A quoted record may span several physical lines. Report its first line.
  function* records(input) {
    const text = input.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n');
    let start = 1, line = 1, delimiter = '', cells = [], value = '';
    let quoted = false, ended = false;
    for (let i = 0; i <= text.length; i++) {
      const c = text[i] ?? '\n';
      if (quoted) {
        if (i === text.length) throw invalid(start, 'Unclosed quoted field.');
        if (c === '"' && text[i + 1] === '"') {
          value += '"';
          i++;
        } else if (c === '"') {
          quoted = false;
          ended = true;
        } else {
          if (c === '\n') line++;
          value += c;
        }
        continue;
      }
      if (!delimiter && (c === ',' || c === '\t')) delimiter = c;
      if (c === delimiter || c === '\n') {
        cells.push(value);
        if (cells.length > keys.length) throw invalid(start, 'Too many columns.');
        value = '';
        ended = false;
        if (c === '\n') {
          if (cells.length > 1 || cells[0].trim()) {
            delimiter ||= ',';
            yield { line: start, cells };
          }
          cells = [];
          start = ++line;
        }
      } else if (ended) {
        throw invalid(start, 'Unexpected text after closing quote.');
      } else if (c === '"') {
        if (value) throw invalid(start, 'Unexpected quote in field.');
        quoted = true;
      } else {
        value += c;
      }
    }
  }

  function columns(cells, line) {
    const fields = cells.map((s, i) => {
      const key = headers.get(label(s));
      if (!key) throw invalid(line, 'Unknown header in column ' + (i + 1) + '. Use the CSV template.');
      return key;
    });
    if (!fields.includes('company')) throw invalid(line, 'Missing company column.');
    if (new Set(fields).size !== fields.length) throw invalid(line, 'Duplicate column.');
    return fields;
  }

  function dealKey(deal) {
    return JSON.stringify([deal.company, deal.product || ''].map(v => v.trim().toLowerCase()));
  }

  function parse(text, existingDeals = [], today = pipeline.today()) {
    if (typeof text !== 'string') throw new Error('Expected CSV or TSV text.');
    const seen = new Set(existingDeals.map(dealKey));
    const ids = new Set(existingDeals.map(d => d.id));
    const added = [];
    let fields, skipped = 0;
    for (const { line, cells } of records(text)) {
      if (!fields) {
        fields = columns(cells, line);
        continue;
      }
      if (cells.length !== fields.length) throw invalid(line, 'Column count differs from the header.');
      const data = {};
      fields.forEach((key, i) => {
        const v = cells[i].trim();
        data[key] = v.startsWith("'") && dangerous.test(v) ? v.slice(1) : v;
      });
      const stage = (data.stage || 'lead').toLowerCase();
      const channel = (data.channel || 'email').toLowerCase();
      data.stage = stages.get(stage) || stage;
      data.channel = channels.get(channel) || channel;
      if (!data.date) data.date = ['won', 'lost'].includes(data.stage) ? '' : today;
      if (data.amount && !/^\d+(?:\.\d{1,2})?$/.test(data.amount)) {
        throw invalid(line, 'Use a nonnegative USD amount without currency symbols or grouping separators.');
      }
      data.amount = data.amount ? Number(data.amount) : null;
      data.id = 'd' + Array.from(globalThis.crypto.getRandomValues(new Uint32Array(3)), n => n.toString(36)).join('');
      if (ids.has(data.id)) throw invalid(line, 'ID collision. Try importing again.');
      let deal;
      try {
        deal = pipeline.normalize(data);
      } catch (error) {
        throw invalid(line, error.message);
      }
      const key = dealKey(deal);
      if (seen.has(key)) {
        skipped++;
        continue;
      }
      if (existingDeals.length + added.length >= 1000) throw invalid(line, 'Limit of 1,000 deals exceeded.');
      seen.add(key);
      ids.add(deal.id);
      added.push(deal);
    }
    if (!added.length && !skipped) throw invalid(1, 'Include a header and at least one buyer.');
    return { added, skipped };
  }

  const api = Object.freeze({ template, parse, exportRows });
  if (commonJS) module.exports = api;
  else globalThis.LeadCSV = api;
})();
