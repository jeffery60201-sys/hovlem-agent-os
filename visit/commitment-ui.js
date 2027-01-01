// SPDX-License-Identifier: MIT
// Dialog content only. Notes and draft text stay in this mounted view.
(function (win) {
  'use strict';

  function mount(root, { en = false, notes = '' } = {}) {
    const doc = root.ownerDocument;
    const t = (zh, english) => en ? english : zh;
    const engine = win.VisitPromises;
    const labels = {
      confirmed: t('廠方已承諾', 'Factory committed'),
      conditional: t('有附帶條件', 'Conditional'),
      estimate: t('廠方預估', 'Factory estimate'),
      wish: t('期望日期', 'Requested'),
      withdrawn: t('原排程已撤回或遭否定', 'Schedule withdrawn or ruled out'),
      pending: t('待確認', 'Pending review'),
      shipped: t('廠方回報已出貨', 'Dispatch reported'),
      excluded: t('非大貨出貨', 'Other milestone'),
      ambiguous: t('日期有歧義', 'Ambiguous date')
    };
    const speakers = {
      factory: t('廠方', 'Factory'), buyer: t('買方', 'Buyer'), sales: t('業務', 'Sales'),
      other: t('其他', 'Other'), unknown: t('發話人不明', 'Unknown speaker')
    };
    function el(parent, tag, value = '', id = '', className = '') {
      const node = doc.createElement(tag);
      if (id) node.id = id;
      if (className) node.className = className;
      if (value) node.textContent = value;
      if (tag === 'button') node.type = 'button';
      parent.appendChild(node);
      return node;
    }
    root.replaceChildren();
    const form = el(root, 'div', '', '', 'pilotForm commitmentForm');
    form.lang = en ? 'en' : 'zh-Hant';
    el(form, 'p', t(
      '每次只看一個品號、一個批次。請由舊到新排列筆記或郵件，標明發話人。數字日期按月／日判讀，未寫年份就保留原文。',
      'Review one SKU and one lot at a time. Put the oldest message first and label each speaker. Numeric dates use month/day. Missing years stay blank.'
    ), '', 'panelIntro');
    if (!engine || typeof engine.analyze !== 'function') {
      el(form, 'p', t('出貨判讀功能未載入，請重新開啟頁面。', 'The review tool could not load. Reopen the page.'), '', 'error').role = 'alert';
      return;
    }

    const original = typeof notes === 'string' && notes.trim() ? notes : '';
    const examples = el(form, 'label', t('使用筆記或虛構範例', 'Notes or fictional examples'));
    const picker = el(examples, 'select', '', 'commitmentExample');
    const own = el(picker, 'option', original ? t('本次訪廠筆記', 'Current visit notes') : t('自行輸入', 'Enter my own notes'));
    own.value = '';
    const names = [
      t('業務希望，廠方待查', 'Sales request under review'),
      t('大貨出貨承諾', 'Bulk shipment confirmed'),
      t('等色卡核准', 'Color approval pending'),
      t('只寄樣品', 'Sample shipment only'),
      t('撤回原排程', 'Schedule withdrawn'),
      t('買方期望與廠方改期', 'Requested and revised dates'),
      t('買方希望出貨日', 'Buyer request'),
      t('暫估出貨日', 'Estimated shipment'),
      t('實際出貨', 'Actual dispatch')
    ];
    engine.samples.forEach((item, index) => {
      el(picker, 'option', t('範例 ', 'Example ') + (index + 1) + ' · ' + (names[index] || item.text.slice(0, 40))).value = String(index);
    });
    const entry = el(form, 'label', t('筆記或郵件原文', 'Original notes or email'));
    const text = el(entry, 'textarea', '', 'commitmentText');
    text.rows = 4;
    text.spellcheck = false;
    text.autocomplete = 'off';
    text.value = original || engine.samples[0]?.text || '';
    picker.value = original || !engine.samples.length ? '' : '0';

    const controls = el(form, 'div', '', '', 'buttons');
    const run = el(controls, 'button', t('判讀出貨承諾', 'Review shipment'), 'commitmentAnalyze', 'primary');
    const feedback = el(controls, 'span', '', 'commitmentFeedback', 'subtle');
    feedback.setAttribute('role', 'status');
    const result = el(form, 'div', '', 'commitmentResult');
    const status = el(result, 'h3', '', 'commitmentStatus');
    status.tabIndex = -1;
    const facts = el(result, 'dl', '', '', 'commitmentFacts');
    function fact(name, id) {
      const cell = el(facts, 'div');
      el(cell, 'dt', name);
      return el(cell, 'dd', '', id);
    }
    const sku = fact(t('品號', 'SKU'), 'commitmentSku');
    const lot = fact(t('批次', 'Lot'), 'commitmentBatch');
    const requested = fact(t('期望出貨日', 'Requested date'), 'commitmentRequested');
    const date = fact(t('廠方承諾日', 'Committed date'), 'commitmentDate');
    const reason = el(result, 'p', '', 'commitmentReason');
    const next = el(result, 'p', '', 'commitmentNext', 'tip');
    el(result, 'h4', t('判讀依據', 'Source evidence'));
    const evidence = el(result, 'blockquote', '', 'commitmentEvidence');
    el(result, 'h4', t('原文紀錄', 'Events in input order'));
    const events = el(result, 'ol', '', 'commitmentEvents');
    const noEvents = el(result, 'p', t('未辨識出出貨相關敘述。', 'No shipment statements identified.'), '', 'subtle');
    el(result, 'h4', t('內部草稿', 'Internal drafts'));
    const drafts = el(result, 'div', '', '', 'commitmentDrafts');
    const boss = el(drafts, 'div', '', 'commitmentBoss');
    const sales = el(drafts, 'div', '', 'commitmentSales');
    const checkLabel = el(result, 'label', '', '', 'commitmentReview');
    const reviewed = el(checkLabel, 'input', '', 'commitmentReviewed');
    reviewed.type = 'checkbox';
    el(checkLabel, 'span', t(
      '我已核對原文、發話人、日期、品號與批次，並檢查兩段草稿。',
      'I checked the source, speaker, dates, SKU, lot and both drafts.'
    ));
    const copyBar = el(result, 'div', '', '', 'buttons');
    const copy = el(copyBar, 'button', t('複製兩段草稿', 'Copy both drafts'), 'commitmentCopy', 'outline');
    const copyStatus = el(copyBar, 'span', '', 'commitmentCopyStatus', 'subtle');
    copyStatus.setAttribute('role', 'status');
    const manual = el(result, 'textarea', '', 'commitmentManual');
    manual.readOnly = true;
    manual.rows = 4;
    manual.setAttribute('aria-label', t('手動複製已核對的草稿', 'Manually copy reviewed drafts'));

    const noSend = t('僅供複製，不會自動發送。', 'Copy only. Nothing is sent automatically.');
    let snapshot = null;
    let generation = 0;
    function resetReview() {
      generation++;
      reviewed.checked = false;
      copy.disabled = true;
      copyStatus.textContent = noSend;
      manual.value = '';
      manual.hidden = true;
    }
    function invalidate() {
      snapshot = null;
      resetReview();
      result.hidden = true;
      events.replaceChildren();
      status.removeAttribute('data-status');
      for (const node of [status, sku, lot, requested, date, reason, next, evidence, boss, sales]) node.textContent = '';
      run.disabled = !text.value.trim();
      feedback.textContent = run.disabled ? t('請輸入原文。', 'Enter the original text.') : t('請判讀目前原文。', 'Review the current text.');
    }
    function draftLines(data, mixed) {
      const subject = [data.sku, data.batch && t('批次 ', 'Lot ') + data.batch].filter(Boolean).join(' · ');
      const prefix = subject && !mixed ? subject + ' · ' : '';
      const sent = data.events.slice().reverse().find(e => e.action === 'shipped');
      const actual = sent?.date ? t('，日期為 ', ' on ') + sent.date : '';
      const summary = {
        confirmed: t('廠方承諾於 ' + data.date + ' 出貨。', 'The factory committed to shipping on ' + data.date + '.'),
        withdrawn: t('原日期已失效，需取得新排程。', 'The earlier date is no longer valid. A new schedule is needed.'),
        conditional: t('出貨仍有前提，待廠方再次確認。', 'Shipment is conditional. Factory confirmation is still needed.'),
        estimate: t('廠方只提供預估日期。', 'The factory supplied an estimate only.'),
        wish: t('目前只有期望日期，廠方尚未承諾。', 'Only the requested date is recorded. The factory has yet to commit.'),
        shipped: t('廠方回報已出貨', 'The factory reported dispatch') + actual + t('。', '.'),
        pending: mixed ? t('記錄涉及多筆訂單、品號或批次，請分開核對。', 'Separate the orders, items or lots for review.') :
          t('尚無可採用的廠方出貨承諾。', 'A firm factory ship date has yet to be established.')
      };
      const salesLine = data.status === 'confirmed' ?
        t('廠方承諾出貨日為 ' + data.date + '，到貨日需另行確認。', 'The factory committed to dispatch on ' + data.date + '. Check the arrival date separately.') :
        data.status === 'shipped' ? t('請核對出貨單與實際數量，再更新客戶。', 'Verify the dispatch note and quantity before updating the customer.') :
        data.status === 'withdrawn' ? t('請停用原日期，等待廠方書面確認新排程。', 'Stop using the earlier date and request a new schedule in writing.') :
        t('請先取得本批大貨的書面出貨確認，再向客戶承諾日期。', 'Get written factory confirmation for this lot before promising a date to the customer.');
      boss.textContent = t('主管｜', 'Manager · ') + prefix + summary[data.status];
      sales.textContent = t('業務｜', 'Sales · ') + prefix + salesLine;
    }
    function analyze() {
      invalidate();
      if (run.disabled) return;
      const data = engine.analyze(text.value);
      const mixed = !data.evidence && data.events.length > 0;
      const missing = t('未辨識', 'Unidentified');
      sku.textContent = data.sku || missing;
      lot.textContent = data.batch || missing;
      requested.textContent = data.requested || '—';
      date.textContent = data.date || '—';
      status.dataset.status = data.status;
      status.textContent = labels[data.status];
      reason.textContent = en ? data.reasonEn : data.reason;
      next.textContent = en ? data.nextEn : data.next;
      evidence.textContent = data.evidence || t('沒有可單獨引用的依據。', 'No single source quote applies.');
      noEvents.hidden = data.events.length > 0;
      for (const event of data.events) {
        const item = el(events, 'li');
        item.dataset.action = event.action;
        const fields = [t('第 ' + event.line + ' 行', 'Line ' + event.line), speakers[event.speaker], labels[event.action], event.date];
        el(item, 'strong', fields.filter(Boolean).join(' · '));
        el(item, 'div', event.source);
      }
      draftLines(data, mixed);
      snapshot = text.value;
      result.hidden = false;
      feedback.textContent = t('已判讀，請核對原文。', 'Review ready. Check the source.');
      status.focus();
    }
    function current() {
      return snapshot !== null && text.value === snapshot && !result.hidden;
    }
    picker.addEventListener('change', () => {
      text.value = picker.value === '' ? original : engine.samples[Number(picker.value)].text;
      invalidate();
    });
    text.addEventListener('input', () => {
      picker.selectedIndex = -1;
      invalidate();
    });
    run.addEventListener('click', analyze);
    reviewed.addEventListener('change', () => {
      if (!current()) return invalidate();
      if (!reviewed.checked) return resetReview();
      copy.disabled = false;
    });
    copy.addEventListener('click', async () => {
      if (!current()) return invalidate();
      if (!reviewed.checked || copy.disabled) return;
      const version = generation;
      const value = boss.textContent + '\n' + sales.textContent;
      copy.disabled = true;
      try {
        await win.navigator.clipboard.writeText(value);
        if (generation === version && current()) copyStatus.textContent = t('已複製兩段草稿，尚未發送。', 'Both drafts copied. Nothing sent.');
      } catch {
        if (generation !== version || !current() || !reviewed.checked) return;
        copyStatus.textContent = t('請手動複製下方已選取的文字。', 'Copy the selected text below manually.');
        manual.value = value;
        manual.hidden = false;
        manual.focus();
        manual.select();
      } finally {
        if (generation === version && current()) copy.disabled = !reviewed.checked;
      }
    });
    invalidate();
  }

  win.VisitCommitmentUI = { mount };
})(window);
