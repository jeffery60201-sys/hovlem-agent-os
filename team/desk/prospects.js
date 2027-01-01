// SPDX-License-Identifier: MIT
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TradeProspects = factory();
})(globalThis, function () {
  'use strict';

  // Fictional training records. The second Pinehaven entry is an older contact log.
  function sample() {
    const base = { country: 'US', category: 'Seasonal decor', contacted: false, blocked: false };
    return [
      { ...base, company: 'Alderwick Imports', domain: 'alderwick.example', channel: 'Importer' },
      { ...base, company: 'Juniper Quay Wholesale', domain: 'juniperquay.example', channel: 'Wholesaler' },
      { ...base, company: 'Pinehaven Imports', domain: 'pinehaven.example', channel: 'Importer' },
      { ...base, company: 'Pinehaven Imports Co.', domain: 'https://WWW.Pinehaven.EXAMPLE/about', channel: 'Importer', contacted: true },
      { ...base, company: 'Harborfoil Supply', domain: 'harborfoil.example', channel: 'Wholesaler', blocked: true },
      { ...base, company: 'Lakecreek Home', domain: 'lakecreek.example', channel: 'Retailer', country: 'CA' },
    ];
  }

  function clean(value) {
    if (typeof value !== 'string' || /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(value)) return '';
    return value.normalize('NFKC').trim().replace(/\s+/g, ' ');
  }

  function key(value) {
    return clean(value).toLowerCase().replaceAll('é', 'e');
  }

  // Parse a supplied host or HTTP(S) URL locally. This does not verify ownership,
  // resolve DNS, fetch pages, or collapse unrelated subdomains into one company.
  function normalizeDomain(value) {
    const match = clean(value).toLowerCase().match(/^(?:https?:\/\/)?([^/?#:@%\\\s]+)(?::(\d{1,5}))?(?:[/?#].*)?$/);
    if (!match || Number(match[2]) > 65535) return '';
    let host = match[1];
    if (/[^\x00-\x7F]/.test(host) || host.includes('xn--')) {
      try { host = new URL('https://' + host).hostname; }
      catch { return ''; }
    }
    host = host.replace(/^www\./, '').replace(/\.$/, '');
    if (host.length > 253 || !/\.(?:[a-z]{2,63}|xn--[a-z0-9-]+)$/.test(host)) return '';
    const validLabel = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
    return host.split('.').every(label => validLabel.test(label)) ? host : '';
  }

  const markets = new Map([
    ['US', ['us', 'usa', 'u.s.', 'united states', 'united states of america', '美國']],
    ['CA', ['ca', 'canada', '加拿大']],
  ]);
  const channels = new Map([
    ['Importer', ['importer', 'importers', '進口商']],
    ['Wholesaler', ['wholesaler', 'wholesalers', 'wholesale', '批發商']],
    ['Retailer', ['retailer', 'retail', '零售商']],
  ]);
  const categories = new Map([
    ['Seasonal decor', ['seasonal decor', 'seasonal decorations', 'holiday decor', '季節裝飾', '季節性裝飾', '節慶裝飾']],
  ]);

  function canonical(value, aliases) {
    const lookup = key(value);
    for (const [label, names] of aliases) if (names.includes(lookup)) return label;
    return clean(value);
  }

  function groupByDomain(rows) {
    const groups = new Map();
    for (const row of rows) {
      if (!row || typeof row !== 'object' || Array.isArray(row)) continue;
      const domain = normalizeDomain(row.domain);
      if (!domain) continue;
      const company = clean(row.company);
      const country = canonical(row.country, markets);
      const channel = canonical(row.channel, channels);
      const category = canonical(row.category, categories);
      const group = groups.get(domain) || {
        record: { company, domain, country, channel, category, contacted: false, blocked: false },
        needsReview: false,
        terms: [domain],
      };
      const { record } = group;
      record.contacted ||= row.contacted === true;
      record.blocked ||= row.blocked === true;
      group.needsReview ||= typeof row.contacted !== 'boolean' || typeof row.blocked !== 'boolean'
        || !company || !/[\p{L}\p{N}]/u.test(company) || /[<>]/.test(company)
        || !country || !channel || !category
        || country !== record.country || channel !== record.channel || category !== record.category;
      group.terms.push(company, country, channel, category,
        ...(markets.get(country) || []), ...(channels.get(channel) || []), ...(categories.get(category) || []));
      groups.set(domain, group);
    }
    return groups.values();
  }

  function draftFor(company) {
    return [
      'Subject: LT-12 Rev B lantern for your seasonal assortment',
      'Hello ' + company + ' team,',
      'Are you considering lanterns for your next seasonal collection? I’d be happy to send a short overview of the LT-12 Rev B lantern for your buying team to review.',
      'Would that be useful, or is there someone else I should reach out to?',
      'Best,\n[Your name]',
    ].join('\n\n');
  }

  function assess({ record, needsReview }) {
    const { country, channel, category, blocked, contacted } = record;
    const reasons = [];
    let score = 0;
    let status = 'REVIEW';
    if (blocked) {
      status = 'BLOCKED';
      reasons.push('已列入封鎖名單，請勿聯繫');
    } else if (contacted) {
      status = 'CONTACTED';
      reasons.push('同一網域已有聯繫紀錄，避免重複開發');
    } else if (needsReview) {
      reasons.push('資料缺漏、格式錯誤或紀錄不一致，請人工確認');
    } else {
      if (country === 'US') { score += 35; reasons.push('美國市場 +35'); }
      else reasons.push('市場不符，請確認銷售地區');
      if (category === 'Seasonal decor') { score += 35; reasons.push('季節裝飾品 +35'); }
      else reasons.push('請確認是否採購季節裝飾品');
      if (channel === 'Importer') { score += 30; reasons.push('進口商 +30'); }
      else if (channel === 'Wholesaler') { score += 25; reasons.push('批發商 +25'); }
      else reasons.push('請確認進口或批發資格');
      if (score >= 95) status = 'NEW';
    }
    return { ...record, score, reasons, status, draft: status === 'NEW' ? draftFor(record.company) : '' };
  }

  /**
   * Supply the complete, locally verified list including prior contact and opt-out
   * rows. Each row requires strings company, domain, country, channel, category
   * and booleans contacted, blocked. Rows without a usable domain are skipped.
   * Returns one row per normalized host, adding score (0–100), reasons (zh-TW),
   * status (NEW, CONTACTED, BLOCKED or REVIEW) and draft (English text for NEW
   * only). Query terms match local names, domains, markets, channels and categories.
   */
  function rank(rows, query = '') {
    if (!Array.isArray(rows) || typeof query !== 'string') return [];
    const words = key(query).split(' ');
    if (query.trim() && !words[0]) return [];
    const results = [];
    // Filter last so a query matching only a new alias cannot hide a prior opt-out.
    for (const group of groupByDomain(rows)) {
      const text = key(group.terms.join(' '));
      if (words.every(word => text.includes(word))) results.push(assess(group));
    }
    return results.sort((a, b) => b.score - a.score || a.domain.localeCompare(b.domain, 'en'));
  }

  return { sample, rank };
});
