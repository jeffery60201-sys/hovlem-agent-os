// SPDX-License-Identifier: MIT
(function (host, build) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = build();
  else host.VisitTiming = build();
})(globalThis, function () {
  'use strict';

  const phases = ['human', 'ai', 'review'];
  const errors = ['FalseCommitment', 'MissedPromise', 'Date', 'Major'];
  const quality = errors.flatMap(e => ['human' + e, 'ai' + e]);
  const counts = ['corrections', ...quality];
  const fields = [...phases, ...counts, 'api'];
  const operations = ['generate', 'review', 'edit', 'copy', 'export', 'clear', 'import',
    'approve', 'reject', 'save', 'reset', 'undo', 'redo', 'sample', 'correct', 'check', 'other'];
  const schema = 'hovlem.visit.paired.v1';
  const limit = 200;
  const maxBytes = 2 * 1024 * 1024;
  const maxEvents = 20000;
  const order = id => id % 2 ? ['human', 'ai', 'review'] : ['ai', 'review', 'human'];
  const blank = id => ({
    id, ...Object.fromEntries(fields.map(key => [key, null])), events: []
  });
  function createStudy(mode = 'trial') {
    if (!['trial', 'real'].includes(mode)) throw Error('mode');
    return {schema, mode, wage: null, cases: Array.from({length: 10}, (_, i) => blank(i + 1))};
  }

  // Null is deliberately distinct from an observed zero, including zero review time.
  function valid(key, value) {
    if (value === null) return true;
    if (!Number.isFinite(value) || value < 0) return false;
    if (counts.includes(key)) return Number.isInteger(value) && value <= 999999;
    if (phases.includes(key)) return value <= 86400 && (key === 'review' || value > 0);
    return (key === 'api' || key === 'wage') && value <= 1e9;
  }
  function exact(obj, keys) {
    return obj && typeof obj === 'object' && !Array.isArray(obj) &&
      Object.keys(obj).length === keys.length && keys.every(k => Object.hasOwn(obj, k));
  }
  function eventCount(s) {
    return s.cases.reduce((n, c) => n + c.events.length, 0);
  }
  function validate(s) {
    if (!exact(s, ['schema', 'mode', 'wage', 'cases']) || s.schema !== schema ||
        !['real', 'trial'].includes(s.mode) || !valid('wage', s.wage) ||
        !Array.isArray(s.cases) || s.cases.length < 10 || s.cases.length > limit) throw Error('study');
    for (const [index, c] of s.cases.entries()) {
      // Canonical, consecutive IDs prevent duplicate rows and keep the prescribed order stable.
      if (!exact(c, ['id', ...fields, 'events']) || c.id !== index + 1 ||
          !fields.every(key => valid(key, c[key])) || !Array.isArray(c.events)) throw Error('case');
      for (const event of c.events) {
        if (!exact(event, ['phase', 'kind', 'seconds']) || !phases.includes(event.phase) ||
            ![...operations, 'start', 'pause', 'manual'].includes(event.kind) ||
            !(typeof event.seconds === 'number' && valid('review', event.seconds))) throw Error('event');
      }
    }
    if (eventCount(s) > maxEvents) throw Error('events');
    return s;
  }
  function restore(raw) {
    if (typeof raw !== 'string' || raw.length > maxBytes) throw Error('file');
    return validate(JSON.parse(raw));
  }
  function median(values) {
    const sorted = [...values].sort((a, b) => a - b);
    const half = sorted.length >> 1;
    if (!sorted.length) return null;
    return sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2;
  }
  const paired = c => phases.every(key => c[key] !== null && valid(key, c[key]));
  const assessed = c => paired(c) && counts.every(key => c[key] !== null);
  const started = c => fields.some(key => c[key] !== null) || c.events.length > 0;
  function summarize(s) {
    validate(s);
    const rows = s.cases.filter(paired);
    const pairs = rows.length;
    const sum = fn => pairs ? rows.reduce((a, c) => a + fn(c), 0) : null;
    const total = key => rows.some(c => c[key] === null) ? null : sum(c => c[key]);
    const manual = total('human');
    const assisted = sum(c => c.ai + c.review);
    const saved = pairs ? manual - assisted : null;
    const api = total('api');
    const priced = pairs > 0 && s.wage !== null;
    const manualCost = priced ? manual / 3600 * s.wage : null;
    const assistedLabor = priced ? assisted / 3600 * s.wage : null;
    const assistedCost = priced && api !== null ? assistedLabor + api : null;
    const net = assistedCost !== null ? manualCost - assistedCost : null;
    return {
      pairs, assessed: rows.filter(assessed).length, manual, assisted, saved,
      ai: total('ai'), review: total('review'), pct: pairs ? saved / manual * 100 : null,
      medianHuman: median(rows.map(c => c.human)), medianAssisted: median(rows.map(c => c.ai + c.review)),
      counts: Object.fromEntries(counts.map(k => [k, total(k)])),
      manualCost, assistedLabor, api, assistedCost, net,
      laborSaved: priced ? manualCost - assistedLabor : null,
      roi: assistedCost > 0 ? net / assistedCost * 100 : null
    };
  }

  const studies = {trial: createStudy(), real: createStudy('real')};
  const selection = {trial: 0, real: 0};
  const changed = new Set();
  const drafts = new Map();
  let mode = 'trial', root, en, clock = null, interval;
  const t = (zh, english) => en ? english : zh;
  const study = () => studies[mode];
  const current = () => study().cases[selection[mode]];
  function active() { return clock?.phase || null; }
  function elapsed(timer, now) {
    return Math.min(86400, Math.round((timer.base + Math.max(0, now - timer.start) / 1000) * 1000) / 1000);
  }
  function append(phase, kind, seconds) {
    if (eventCount(study()) >= maxEvents) return false;
    current().events.push({phase, kind, seconds});
    changed.add(mode);
    return true;
  }
  function record(kind) {
    return !!clock && operations.includes(kind) &&
      append(clock.phase, kind, elapsed(clock, performance.now()));
  }
  function start(phase) {
    if (clock || !phases.includes(phase) || drafts.size || current()[phase] >= 86400) return;
    clock = {phase, start: performance.now(), base: current()[phase] || 0};
    append(phase, 'start', clock.base);
    changed.add(mode);
    interval = setInterval(tick, 150);
    draw();
  }
  function pause() {
    if (!clock) return;
    const seconds = elapsed(clock, performance.now());
    const {phase} = clock;
    current()[phase] = seconds || (phase === 'review' ? 0 : null);
    append(phase, 'pause', seconds);
    clock = null;
    clearInterval(interval);
    if (root?.querySelector('.timing')) draw();
  }
  function tick() {
    if (!clock) return;
    const seconds = elapsed(clock, performance.now());
    if (seconds >= 86400) return pause();
    const input = root?.querySelector('.timing [name="' + clock.phase + '"]');
    if (input) input.value = seconds.toFixed(1);
  }
  function unload(event) {
    if (changed.size || drafts.size || clock) {
      event.preventDefault();
      event.returnValue = true;
    }
  }

  const $ = selector => root.querySelector('.timing ' + selector);
  const format = v => v == null || !Number.isFinite(v) ? t('未測', 'Untested') :
    v.toLocaleString(en ? 'en' : 'zh-TW', {maximumFractionDigits: 3});
  const pct = v => format(v) + (v === null ? '' : '%');
  const secs = v => format(v) + (v === null ? '' : t(' 秒', ' s'));
  const errorTitles = () => [t('擅自承諾', 'False commitment'), t('遺漏承諾', 'Missed promise'),
    t('日期錯誤', 'Wrong date'), t('重大錯誤', 'Major error')];
  const name = key => ({
    human: t('人工', 'Manual'), ai: t('AI 操作', 'AI work'), review: t('覆核與修正', 'Review & fixes')
  })[key];
  const modeTitle = m => m === 'real' ? t('實測', 'Field study') : t('虛構練習', 'Fictional trial');
  const number = id => '#' + String(id).padStart(2, '0');
  function field(key, label, hidden = false) {
    const value = key === 'wage' ? study().wage : current()[key];
    return `<label${hidden ? ' class="timing-cell"' : ''}><span>${label}</span>
      <input name="${key}" inputmode="${counts.includes(key) ? 'numeric' : 'decimal'}"
        type="text" autocomplete="off" maxlength="18" placeholder="${t('未測', 'Untested')}"
        value="${value ?? ''}"${clock?.phase === key ? ' readonly' : ''}></label>`;
  }
  function draw() {
    if (!root) return;
    const c = current(), s = study();
    const locked = clock ? 'disabled' : '';
    const titleHuman = t('人工', 'Manual'), titleAI = t('AI＋覆核', 'AI + review');
    const oldDetails = $('details')?.open;
    root.innerHTML = `<section class="timing" lang="${en ? 'en' : 'zh-TW'}">
      <div class="timing-row">
        <label>${t('紀錄類型', 'Study')}<select data-mode data-lock ${locked}>
          ${['trial', 'real'].map(m => `<option value="${m}" ${m === mode ? 'selected' : ''}>${modeTitle(m)}</option>`).join('')}
        </select></label>
        <label>${t('案件編號', 'Case')}<select data-case data-lock ${locked}>
          ${s.cases.map(r => `<option value="${r.id}" ${r === c ? 'selected' : ''}>${caseTitle(r)}</option>`).join('')}
        </select></label>
      </div>
      <div class="timing-summary" data-summary></div>
      <p>${mode === 'trial' ? t('此區只供練習，與實測分開。', 'Practice stays separate from field results. ') : ''}
        ${t('同一案件只用一個編號。兩次從相同原始資料開始，交替先做人工或 AI。每組至少 10 案。',
          'Use one ID per case. Start both runs from the same input. Alternate which method goes first. Aim for at least 10 pairs.')}</p>
      <h3>${number(c.id)} · ${t('依序計時或輸入秒數', 'Time in order or enter seconds')}</h3>
      ${order(c.id).map((phase, i) => `<div class="timing-phase">
        <b>${i + 1}. ${name(phase)}</b>${field(phase, name(phase) + t('秒數', ' seconds'), true)}
        ${phase === active() ? `<button type="button" class="timing-primary" data-pause>${t('暫停', 'Pause')}</button>` :
          `<button type="button" data-start="${phase}" data-lock ${locked}>${c[phase] ? t('續計', 'Resume') : t('開始', 'Start')}</button>`}
      </div>`).join('')}
      <p>${t('關閉視窗仍會計時。AI 操作含等待時間，覆核與修正另計。離開工作時請暫停。',
        'Timing continues with this panel closed. Include AI wait time. Time review and edits separately. Pause for interruptions.')}</p>
      <h3>${t('品質核對', 'Quality check')}</h3>
      <div class="timing-grid">
        <span>${t('錯誤次數', 'Errors')}</span><b>${titleHuman}</b><b>${titleAI}</b>
        ${errors.map((key, i) => `<span>${errorTitles()[i]}</span>` +
          field('human' + key, titleHuman + ' ' + errorTitles()[i], true) +
          field('ai' + key, titleAI + ' ' + errorTitles()[i], true)).join('')}
      </div>
      <p>${t('比對最終稿與原始資料。重大錯誤可能與其他類別重疊。確認無誤才填 0。',
        'Compare final drafts with the source. Major errors may overlap other categories. Enter 0 only when verified.')}</p>
      <div class="timing-row">
        ${field('corrections', t('AI 人工修正次數', 'Edits to AI draft'))}
        <button type="button" data-verified>${t('已核對，空白錯誤填 0', 'Verified remaining errors are 0')}</button>
      </div>
      <div class="timing-row">
        ${field('wage', t('本組時薪', 'Wage per hour (study)'))}
        ${field('api', t('本案 API 費', 'API fee (case)'))}
      </div>
      <p>${t('所有金額使用同一幣別。無 API 費請填 0，留空只計人工成本。',
        'Use one currency. Enter 0 for free API use. Blank fees give labor costs only.')}</p>
      <div class="timing-notice" data-warning role="alert"></div>
      <div class="timing-row">
        <button type="button" class="timing-primary" data-save data-lock ${locked}>${t('記錄並切至下一案', 'Save & next case')}</button>
        <span data-progress role="status"></span>
      </div>
      <details ${oldDetails ? 'open' : ''}><summary>${t('本組統計與操作紀錄', 'Study metrics & activity log')}</summary>
        <div data-results></div></details>
      <p>${t('本頁暫存，重新整理會清空。離開前請分組匯出。JSON 僅含編號、數值及計時中的操作類別與相對秒數。',
        'Stored in this tab until reload. Export each study before leaving. JSON contains IDs, measurements, and timed actions with relative seconds only.')}</p>
      <div class="timing-row">
        <button type="button" data-export data-lock ${locked}>${t('匯出本組 JSON', 'Export study JSON')}</button>
        <button type="button" data-restore data-lock ${locked}>${t('還原 JSON', 'Restore JSON')}</button>
        <input type="file" hidden data-file accept="application/json,.json">
      </div>
      <div role="status" data-message></div>
    </section>`;
    for (const [key, raw] of drafts) $(`[name="${key}"]`).value = raw;
    refresh();
    tick();
  }

  function caseTitle(c) {
    return number(c.id) + ' ' + (assessed(c) ? t('已核對', 'Checked') :
      paired(c) ? t('已配對', 'Paired') : started(c) ? t('進行中', 'In progress') : t('未測', 'Untested'));
  }
  function refresh() {
    if (!$('[data-summary]')) return;
    const s = study(), c = current(), a = summarize(s);
    const metrics = rows => rows.map(([label, value]) => `<div><span>${label}</span><strong>${value}</strong></div>`).join('');
    $('[data-case]').selectedOptions[0].textContent = caseTitle(c);
    $('[data-summary]').innerHTML = metrics([
      [modeTitle(mode) + t('配對', ' pairs'), a.pairs + ' / 10+'],
      [t('總節省時間', 'Time saved'), secs(a.saved)],
      [t('總節省比例', 'Time saved (%)'), pct(a.pct)]
    ]);
    $('[data-results]').innerHTML = `<p>${t('只統計三段時間完整的配對。節省比例＝（人工總秒數－AI 與覆核總秒數）÷人工總秒數。負值表示增加。',
      'Only timed pairs count. Time saved (%) = (manual total − assisted total) / manual total × 100. Negative values show increases.')}</p>
      <div class="timing-metrics">${metrics([
        [t('人工總計', 'Manual total'), secs(a.manual)], [t('AI＋覆核總計', 'Assisted total'), secs(a.assisted)],
        [t('AI 操作總計', 'AI work total'), secs(a.ai)], [t('覆核總計', 'Review total'), secs(a.review)],
        [t('人工中位數', 'Manual median'), secs(a.medianHuman)], [t('AI＋覆核中位數', 'Assisted median'), secs(a.medianAssisted)],
        [t('人工成本', 'Manual labor'), format(a.manualCost)], [t('AI 組人工成本', 'Assisted labor'), format(a.assistedLabor)],
        [t('人工成本差額', 'Labor saved'), format(a.laborSaved)], [t('API 費總計', 'Total API fees'), format(a.api)],
        [t('AI 組含費總成本', 'Assisted incl. fees'), format(a.assistedCost)], [t('淨節省', 'Net savings'), format(a.net)],
        [t('淨節省 ÷ AI 組含費總成本', 'Net savings / assisted cost'), a.assistedCost === 0 ? '—' : pct(a.roi)],
        [t('人工修正總次數', 'Total edits'), format(a.counts.corrections)]
      ])}</div>
      <p>${t('品質核對完成', 'Quality checks completed')} ${a.assessed} / ${a.pairs} · ${t('任一配對缺值，該項總計列為未測。', 'Missing values make the corresponding total untested.')}</p>
      <div class="timing-grid"><b>${t('錯誤總計', 'Errors')}</b><b>${t('人工', 'Manual')}</b><b>${t('AI＋覆核', 'Assisted')}</b>
        ${errors.map((key, i) => `<span>${errorTitles()[i]}</span><b>${format(a.counts['human' + key])}</b><b>${format(a.counts['ai' + key])}</b>`).join('')}
      </div>
      <h3>${number(c.id)} · ${t('最近 20 筆操作', 'Latest 20 actions')} (${c.events.length})</h3>
      <ol>${c.events.slice(-20).map(e => `<li>${name(e.phase)} · ${secs(e.seconds)} · ${e.kind}</li>`).join('')}</ol>`;
    $('[data-progress]').textContent = active() ? name(active()) + t('計時中', ' running') : caseTitle(c);
    $('[data-warning]').textContent = drafts.size ? t('請修正紅框數值。次數為非負整數，人工和 AI 秒數需大於 0，最長 24 小時。', 'Fix marked fields. Use whole counts, positive manual and AI times, and a 24-hour maximum.') :
      eventCount(s) >= maxEvents ? t('紀錄已滿，後續僅記秒數。', 'Activity log full. Timing continues.') : '';
    for (const input of root.querySelectorAll('.timing [name]')) input.setAttribute('aria-invalid', String(drafts.has(input.name)));
    for (const el of root.querySelectorAll('.timing [data-lock]')) {
      el.disabled = !!clock || !!drafts.size || (el.dataset.start && c[el.dataset.start] >= 86400);
    }
  }
  function input(event) {
    const el = event.target;
    const key = el.name;
    if ((!fields.includes(key) && key !== 'wage') || key === active()) return;
    const raw = el.value.trim();
    const value = !raw ? null : /^(?:\d+\.?\d*|\.\d+)$/.test(raw) ? Number(raw) : NaN;
    if (!valid(key, value)) {
      // Keep the user's draft visible without reporting the previous measurement.
      drafts.set(key, el.value);
      (key === 'wage' ? study() : current())[key] = null;
      changed.add(mode);
    }
    else {
      drafts.delete(key);
      (key === 'wage' ? study() : current())[key] = value;
      changed.add(mode);
    }
    refresh();
  }
  function download() {
    const data = JSON.stringify(validate(study()));
    const url = URL.createObjectURL(new Blob([data], {type: 'application/json'}));
    const a = document.createElement('a');
    a.href = url;
    a.download = `hovlem-${mode}-${Date.now()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    changed.delete(mode);
    $('[data-message]').textContent = t('請確認下載完成再離開。', 'Verify your download before leaving.');
  }
  async function load(el) {
    const file = el.files[0];
    if (!file) return;
    el.value = '';
    try {
      if (file.size > maxBytes) throw Error('file');
      const data = restore(await file.text());
      if (!root.contains(el) || clock || drafts.size || data.mode !== mode) throw Error('mode');
      if ((study().cases.some(started) || study().wage !== null) &&
          !window.confirm(t('還原會取代本組紀錄。已備份並確認取代？', 'Restore replaces this study. Have you backed it up and want to proceed?'))) return;
      studies[mode] = data;
      selection[mode] = 0;
      changed.delete(mode);
      draw();
      $('[data-message]').textContent = t('已還原本組。', 'Study restored.');
    } catch {
      if (root.contains(el)) $('[data-message]').textContent = t('無法還原。請選相同類型的有效 JSON（2 MB 內）並暫停計時。', 'Use a valid JSON file under 2 MB for the selected study, with timers paused.');
    }
  }
  function change(event) {
    const el = event.target;
    if (phases.includes(el.name) && !drafts.has(el.name) && current()[el.name] !== null) {
      append(el.name, 'manual', current()[el.name]);
      refresh();
    }
    if (clock || drafts.size) return;
    if (el.matches('[data-mode]')) { mode = el.value; draw(); }
    if (el.matches('[data-case]')) { selection[mode] = Number(el.value) - 1; draw(); }
    if (el.matches('[data-file]')) load(el);
  }
  function click(event) {
    const b = event.target.closest('button');
    if (!b || b.disabled) return;
    if (b.hasAttribute('data-pause')) return pause();
    if (b.hasAttribute('data-verified')) {
      for (const key of quality) {
        if (!drafts.has(key) && current()[key] === null) {
          current()[key] = 0;
          $(`[name="${key}"]`).value = '0';
          changed.add(mode);
        }
      }
      return refresh();
    }
    if (clock || drafts.size) return;
    if (b.dataset.start) return start(b.dataset.start);
    if (b.hasAttribute('data-export')) return download();
    if (b.hasAttribute('data-restore')) return $('[data-file]').click();
    if (b.hasAttribute('data-save')) {
      if (!paired(current())) {
        $('[data-warning]').textContent = t('已暫存。請填完三段時間，或用上方選單切換案件。', 'Draft kept. Enter all three times, or switch cases with the menu.');
        return;
      }
      const rows = study().cases;
      let next = rows.findIndex((c, i) => i > selection[mode] && !paired(c));
      if (next < 0) next = rows.findIndex(c => !paired(c));
      if (next < 0) {
        if (rows.length === limit) {
          $('[data-warning]').textContent = t('本組已達 200 案，請匯出。', 'All 200 cases are filled. Export your study.');
          return;
        }
        next = rows.length;
        rows.push(blank(next + 1));
        changed.add(mode);
      }
      selection[mode] = next;
      draw();
      $('[data-case]').focus();
    }
  }
  function mount(container, options = {}) {
    root = container;
    en = !!options.en;
    draw();
    const panel = root.querySelector('.timing');
    // Draws replace the panel, so delegate to its host and ignore other tools.
    for (const type of Object.keys(handlerFor)) {
      container.addEventListener(type, handlerFor[type]);
    }
    window.addEventListener('beforeunload', unload);
    return panel;
  }
  const handlerFor = Object.fromEntries(Object.entries({click, input, change}).map(([type, handle]) =>
    [type, event => {
      if (event.currentTarget === root && event.target.closest('.timing')) handle(event);
    }]));
  return {mount, active, record, order, createStudy, validate, restore, summarize, median, elapsed};
});
