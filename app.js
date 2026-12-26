// SPDX-License-Identifier: MIT
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const engine = globalThis.QuoteEngine;
  const sample = {
    title: 'LED lantern', quantity: 1200, deadline: 45,
    quotes: [
      { id:'q1', name:'Cedar Works', price:4.8, moq:1000, freight:540, setup:120, lead:22, transit:15 },
      { id:'q2', name:'Pine Studio', price:4.55, moq:1500, freight:470, setup:80, lead:18, transit:16 },
      { id:'q3', name:'Moss Supply', price:4.35, moq:1000, freight:510, setup:190, lead:34, transit:16 }
    ]
  };
  const copy = {
    offline: ['Offline mode','離線模式'], kicker: ['Sourcing desk','採購工作台'],
    title: ['Compare supplier quotes','供應商報價比較'], csv: ['Export CSV','匯出 CSV'],
    review: ['AI review prompt','AI 分析指令'], project: ['Product','產品名稱'],
    quantity: ['Units needed','需求數量'], deadline: ['Days to delivery','到貨期限（天）'],
    open: ['Open JSON','開啟 JSON'], save: ['Save JSON','儲存 JSON'],
    comparison: ['Total spend · USD','採購總支出 · 美元'], quotes: ['Supplier quotes','供應商報價'],
    add: ['Add supplier','新增供應商'], remove: ['Remove quote','移除報價'],
    name: ['Supplier','供應商'], price: ['Unit price','單價'], moq: ['MOQ','最低訂量'],
    freight: ['Freight','總運費'], setup: ['Setup','開辦費'], lead: ['Lead days','生產天數'],
    transit: ['Transit days','運輸天數'], sample: ['Load example','載入範例'],
    currency: ['Use USD and calendar days. Enter freight and setup for the entire order.','金額用美元，天數用日曆天。運費和開辦費請填整筆訂單的金額。'],
    math: ['How are quotes ranked?','如何計算及排名？'],
    formula: ['Order the larger of the requested quantity and the minimum order quantity (MOQ). Multiply by unit price, round to cents, then add freight and setup. The lowest total that fits the delivery window wins. Ties use input order.','取需求量與最低訂量中較大的數量，乘以單價，四捨五入至美分，再加上總運費及開辦費。在期限內可到貨的報價中選總額最低者。同價時顯示先輸入的供應商。'],
    limits: ['Time to delivery is production plus transit. Check that quotes use comparable trade terms and freight for the actual order size. Taxes, duties, inspection and other costs are excluded unless already included in the amounts.','生產天數加上運輸天數即為預計到貨天數。請確認報價的貿易條件一致，且運費對應實際訂量。未列入報價的稅費、驗貨費等額外支出不在試算範圍內。'],
    local: ['No automatic uploads or saves. Save JSON before leaving.','資料不會自動上傳或儲存。離開前請儲存 JSON。'],
    privacy: ['Review the text before pasting it into an AI tool. Prices, quantities and dates may still be confidential. Nothing is sent automatically.','複製到 AI 工具前，請先檢查內容。即使隱藏名稱，報價、數量與交期仍可能涉及機密。本頁不會自動傳送資料。'],
    mask: ['Replace names and IDs with neutral labels','隱去品名、供應商名稱和原始編號'],
    copy: ['Copy prompt','複製指令'], copied: ['Copied','已複製'], manual: ['Select and copy the text manually.','請手動選取並複製文字。'],
    close: ['Close','關閉'], winner: ['Lowest on-time total','符合交期的最低總支出'],
    none: ['No quote meets the deadline','所有報價都超過期限'], reviewDays: ['Review timing','請重新確認交期'],
    earliest: ['Earliest arrival in ','最快可在 '], days: [' days',' 天'], arrive: ['','後到貨'],
    early: ['d early','提前'], late: ['d late','晚'], exact: ['On deadline','期限當天'],
    ontime: [' on time',' 家符合交期'], unit: [' units',' 件'],
    spread: ['On-time price spread ','準時方案總價差 '], single: ['One on-time quote','僅一家符合交期'],
    tie: ['Tie for lowest total','最低總價並列'], extra: ['Extra units from MOQ','最低訂量造成的超量'],
    invalid: ['Check the highlighted fields. Use positive quantities, a nonzero price and nonnegative fees and days.','請檢查標示的欄位。數量及單價須大於零，費用與天數不可為負。'],
    replace: ['Replace your current edits? Save JSON first to keep them.','確定取代目前的編輯內容？如需保留，請先儲存 JSON。'],
    failed: ['Could not open this project. Select a valid UTF-8 JSON file up to 128 KiB.','無法開啟專案。請選擇格式正確且不超過 128 KiB 的 UTF-8 JSON 檔。']
  };
  let lang = navigator.language.toLowerCase().startsWith('zh') ? 'zh' : 'en';
  let dirty = false;
  const t = key => copy[key][lang === 'zh' ? 1 : 0];
  const code = index => String.fromCharCode(65 + index);
  const number = value => value.toLocaleString('en-US');
  const usd = value => '$' + value.toLocaleString('en-US', {minimumFractionDigits:2, maximumFractionDigits:2});
  const fields = {
    name: null, price: [0.0001, 100000, 0.0001], moq: [1, 1000000, 1],
    freight: [0, 10000000, 0.01], setup: [0, 10000000, 0.01],
    lead: [0, 3650, 1], transit: [0, 3650, 1]
  };

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function read() {
    const quotes = Array.from($('rows').children, row => {
      const entry = { id: row.dataset.id };
      for (const input of row.querySelectorAll('input')) {
        entry[input.name] = input.type === 'number' ? input.valueAsNumber : input.value.trim();
      }
      return entry;
    });
    return {
      title: $('title').value.trim(), quantity: $('quantity').valueAsNumber,
      deadline: $('deadline').valueAsNumber, quotes
    };
  }

  function refreshLabels() {
    document.documentElement.lang = lang === 'zh' ? 'zh-Hant' : 'en';
    document.title = 'HOVLEM Agent OS · ' + t('title');
    $('language').textContent = lang === 'zh' ? 'English' : '繁體中文';
    $('closeDialog').setAttribute('aria-label', t('close'));
    $('prompt').setAttribute('aria-label', t('review'));
    document.querySelectorAll('[data-t]').forEach(n => { n.textContent = t(n.dataset.t); });
    $('headers').replaceChildren(...Object.keys(fields).map(key => el('span', '', t(key))));
    const rows = $('rows').children;
    $('count').textContent = rows.length;
    $('add').disabled = rows.length >= 12;
    Array.from(rows).forEach((row, i) => {
      row.querySelector('.code').textContent = code(i);
      row.querySelectorAll('input').forEach(input => {
        input.setAttribute('aria-label', code(i) + ' · ' + t(input.name));
      });
      const remove = row.querySelector('button');
      remove.disabled = rows.length <= 1;
      remove.title = t('remove') + ' ' + code(i);
      remove.setAttribute('aria-label', remove.title);
    });
    update();
  }

  function makeRow(quote) {
    const row = el('div','columns');
    row.dataset.id = quote.id;
    for (const [key, range] of Object.entries(fields)) {
      const label = el('label');
      const input = el('input');
      input.name = key;
      input.required = true;
      if (range) {
        input.type = 'number';
        [input.min, input.max, input.step] = range;
        input.className = 'numeric';
      } else {
        input.maxLength = 80;
        label.append(el('span','code'));
      }
      input.value = quote[key] ?? '';
      const caption = el('span');
      caption.dataset.t = key;
      label.append(caption, input);
      row.append(label);
    }
    const remove = el('button','quiet remove');
    remove.innerHTML = '<svg><use href="#trash"/></svg>';
    remove.onclick = () => {
      if ($('rows').children.length <= 1) return;
      const next = row.nextElementSibling || row.previousElementSibling;
      row.remove();
      dirty = true;
      refreshLabels();
      next.querySelector('input').focus();
    };
    row.append(remove);
    return row;
  }

  function load(project) {
    engine.analyze(project);
    const rows = project.quotes.map(makeRow);
    for (const key of ['title','quantity','deadline']) $(key).value = project[key];
    $('rows').replaceChildren(...rows);
    dirty = false;
    document.dispatchEvent(new Event('quote-loaded'));
    refreshLabels();
  }

  function timing(days) {
    if (!days) return t('exact');
    if (lang === 'zh') return t(days > 0 ? 'early' : 'late') + ' ' + Math.abs(days) + ' 天';
    return Math.abs(days) + t(days > 0 ? 'early' : 'late');
  }

  function draw(project, { rows, bestId, spread }) {
    const best = rows.find(r => r.id === bestId);
    const supplier = r => project.quotes.find(q => q.id === r.id).name;
    const ontime = rows.filter(r => r.eligible);
    const max = Math.max(...rows.map(r => r.total));
    const tied = best && ontime.filter(r => r.total === best.total).length > 1;
    $('winnerLabel').textContent = t(best ? (tied ? 'tie' : 'winner') : 'reviewDays');
    $('winner').textContent = best ? supplier(best) : t('none');
    $('total').textContent = best ? usd(best.total) : '';
    $('detail').textContent = best
      ? number(best.units) + t('unit') + '  ·  ' + timing(best.daysLeft)
      : t('earliest') + (project.deadline - Math.max(...rows.map(r => r.daysLeft))) + t('days') + t('arrive');
    $('ontime').textContent = ontime.length + ' / ' + rows.length + t('ontime');
    $('bars').replaceChildren(...rows.map((r, i) => {
      const item = el('div', 'plot' + (!r.eligible ? ' late' : r.id === bestId ? ' best' : ''));
      const label = el('div','name');
      label.title = supplier(r);
      label.append(el('span','code',code(i)), el('span','',supplier(r)));
      const track = el('div','track');
      const bar = el('span');
      bar.style.width = (max ? 100 * r.total / max : 0) + '%';
      track.append(bar);
      item.append(label, track, el('span','cost',usd(r.total)), el('span','status',timing(r.daysLeft)));
      return item;
    }));
    const extras = rows.map((r,i) => r.extra ? code(i) + ' +' + number(r.extra) : '').filter(Boolean);
    const notes = [];
    if (spread !== null) notes.push(t('spread') + usd(spread));
    else if (best) notes.push(t('single'));
    if (extras.length) notes.push(t('extra') + ' ' + extras.join(', '));
    $('spread').textContent = notes.join('   ·   ');
    $('spread').hidden = !notes.length;
    $('decision').hidden = false;
  }

  function notice(message) {
    $('notice').textContent = message;
    $('notice').hidden = !message;
  }

  function update() {
    for (const input of $('sourcing').querySelectorAll('input:not([type])')) {
      input.classList.toggle('bad', !input.value.trim());
    }
    let error = '';
    const project = read();
    try {
      const result = engine.analyze(project);
      draw(project, result);
    } catch (e) {
      $('decision').hidden = true;
      error = t('invalid') + ' ' + e.message;
    }
    notice(error);
    for (const key of ['review','csv','save']) $(key).disabled = Boolean(error);
  }

  function download(filename, content, type) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const link = el('a');
    link.download = filename;
    link.href = url;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }

  $('language').onclick = () => {
    lang = lang === 'en' ? 'zh' : 'en';
    refreshLabels();
    document.dispatchEvent(new Event('desk-language'));
  };
  $('sourcing').addEventListener('input', e => {
    if (!e.target.matches('input') || e.target.type === 'file') return;
    dirty = true;
    update();
  });
  $('sample').onclick = () => {
    if (!dirty || confirm(t('replace'))) load(sample);
  };
  $('add').onclick = () => {
    const ids = new Set(read().quotes.map(q => q.id));
    if (ids.size >= 12) return;
    let n = 1;
    while (ids.has('q' + n)) n++;
    const row = makeRow({ id:'q' + n, freight:0, setup:0 });
    $('rows').append(row);
    dirty = true;
    refreshLabels();
    row.querySelector('input').focus();
  };
  $('open').onclick = () => $('file').click();
  $('file').onchange = async () => {
    const file = $('file').files[0];
    $('file').value = '';
    if (!file) return;
    try {
      if (file.size > 128 * 1024) throw new Error();
      const json = new TextDecoder('utf-8', { fatal:true }).decode(await file.arrayBuffer());
      const data = JSON.parse(json);
      engine.analyze(data);
      if (!dirty || confirm(t('replace'))) load(data);
    } catch {
      notice(t('failed'));
    }
  };
  $('save').onclick = () => {
    download('project.json', JSON.stringify(read(), null, 2) + '\n', 'application/json');
  };
  $('csv').onclick = () => download('comparison.csv', engine.csv(read()), 'text/csv;charset=utf-8');

  function preview() {
    const project = read();
    if ($('mask').checked) {
      project.title = 'Product';
      project.quotes.forEach((q, i) => {
        q.name = 'Supplier ' + code(i);
        q.id = 'q' + (i + 1);
      });
    }
    $('prompt').value = engine.brief(project,lang);
    $('prompt').scrollTop = 0;
    $('copied').textContent = '';
  }
  $('review').onclick = () => {
    $('mask').checked = true;
    preview();
    $('dialog').showModal();
  };
  $('mask').onchange = preview;
  $('closeDialog').onclick = () => $('dialog').close();
  $('copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText($('prompt').value);
      $('copied').textContent = t('copied');
    } catch {
      $('prompt').focus();
      $('prompt').select();
      $('copied').textContent = t('manual');
    }
  };
  // Quote sheets and BD records stay independent until the user links them.
  globalThis.QuoteDesk = Object.freeze({
    get lang() { return lang; },
    get dirty() { return dirty; },
    load, read, download,
    example: () => JSON.parse(JSON.stringify(sample)),
    start(title) {
      $('title').value = title;
      $('quantity').value = '';
      $('deadline').value = '';
      $('rows').replaceChildren(makeRow({ id:'q1', freight:0, setup:0 }));
      dirty = false;
      refreshLabels();
    },
    linked() { dirty = false; }
  });
  load(sample);
})();
