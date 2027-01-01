// SPDX-License-Identifier: MIT
// Local, deterministic review of a single SKU and lot. Input order is oldest first.
// A decision is an evidence pointer, never an instruction to update an order.
(function (root, build) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = build();
  else root.VisitPromises = build();
})(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  const samples = [
    { text: 'SKU: LX-741  批次: D08\n業務希望 3/18 出貨。\n工廠回覆還要查排程。', expected: 'pending', date: '' },
    { text: 'SKU: FN-31  批號 B72\n工廠確認本批大貨 4 月 8 日出貨。', expected: 'confirmed', date: '4 月 8 日' },
    { text: '工廠說若明天核准色卡，5/16 才能出貨。', expected: 'conditional', date: '' },
    { text: 'Supplier: We confirm the sample will ship on May 22.', expected: 'pending', date: '' },
    { text: '工廠昨天承諾 6/19 出貨，今天取消排程，等通知。', expected: 'withdrawn', date: '' },
    { text: 'Buyer requests shipment on July 5.\nFactory: We cannot make July 5, but confirm bulk shipment on July 9.', expected: 'confirmed', date: 'July 9' },
    { text: 'Buyer: Please ship on 8/12.', expected: 'wish', date: '' },
    { text: '廠方預計 9/21 出貨，仍須確認。', expected: 'estimate', date: '' },
    { text: 'Factory: The production lot shipped on 2026-10-06.', expected: 'shipped', date: '' }
  ];

  const copy = {
    confirmed: ['廠方明確承諾出貨日，未見附帶條件。', 'The factory explicitly committed to an unconditional ship date.',
      '核對原文、品號與批次後再對外回覆。', 'Verify the quote, SKU and lot before replying.'],
    conditional: ['廠方的出貨日期仍附有條件。', 'The factory attached a condition to shipment.',
      '確認條件已滿足，再請廠方書面確認出貨日。', 'Resolve the condition and ask the factory to confirm the date in writing.'],
    estimate: ['廠方只提供預估日期。', 'The factory supplied an estimate only.',
      '請廠方明確確認這批大貨的出貨日。', 'Ask the factory for a firm ship date for this lot.'],
    wish: ['目前只有期望出貨日。', 'Only a requested ship date is on record.',
      '向廠方確認能否按期出貨。', 'Ask whether the factory can commit to the requested date.'],
    withdrawn: ['廠方已撤回或否定原排程。', 'The factory withdrew or ruled out the earlier schedule.',
      '停用原日期，請廠方重新書面確認。', 'Retire the earlier date and request a new written commitment.'],
    shipped: ['廠方回報已出貨，這是實績紀錄。', 'The factory reported actual dispatch.',
      '核對出貨單、批次及實際數量。', 'Verify the dispatch note, lot and quantity.'],
    pending: ['缺少廠方明確且有日期的大貨出貨承諾。', 'No dated, explicit factory commitment to bulk dispatch was established.',
      '請廠方在同一則回覆中確認批次及大貨出貨日期。', 'Ask the factory to identify the lot and confirm the bulk ship date in one reply.'],
    ambiguous: ['日期、發話人或不同版本的說法有歧義。', 'Dates, attribution or competing statements require review.',
      '核對原始信件與先後順序，請廠方重述唯一有效日期。', 'Check the original thread order and request one current date from the factory.'],
    scope: ['記錄涉及多個品號、批次或訂單。', 'Multiple items, lots or orders may be present.',
      '分開每個品號、批次及訂單，再逐筆核對。', 'Separate the records by SKU, lot and order before reviewing.']
  };

  const months = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';
  const named = '(?:' + months + ')\\.?';
  const day = '\\d{1,2}(?:st|nd|rd|th)?';
  const year = '(?:(?:,\\s*|\\s+)\\d{4})?';
  const datePattern = new RegExp('(?<![a-z0-9/.-])(?:' +
    '\\d{4}[-/.]\\d{1,2}[-/.]\\d{1,2}|\\d{1,2}[/.-]\\d{1,2}(?:[/.-]\\d{2,4})?|' +
    '(?:\\d{4}\\s*年\\s*)?\\d{1,2}\\s*月\\s*\\d{1,2}\\s*[日號]?|' +
    named + '\\s+' + day + year + '|' + day + '\\s+' + named + year +
    ')(?![a-z0-9/]|[.-]\\d)', 'gi');

  // Validate calendar bounds without inventing a year or converting local date notation.
  function validDate(raw) {
    const numbers = raw.match(/\d+/g).map(Number);
    const m = raw.toLowerCase().match(new RegExp(months));
    let month, d, y;
    if (m) {
      month = 'jan feb mar apr may jun jul aug sep oct nov dec'.indexOf(m[0].slice(0, 3)) / 4 + 1;
      [d, y] = numbers;
    } else if (/^\d{4}/.test(raw)) [y, month, d] = numbers;
    else [month, d, y] = numbers;
    if (y !== undefined && y < 1000) return false;
    const leap = !y || (y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0));
    return month > 0 && month <= 12 && d > 0 && d <= [0,31,leap ? 29 : 28,31,30,31,30,31,31,30,31,30,31][month];
  }

  const speakerNames = {
    factory: /工廠|廠方|廠商|供應商|製造商|生產廠|\b(?:factory|supplier|manufacturer|vendor)\b/i,
    buyer: /買方|買家|客戶|客人|採購|\b(?:buyer|customer|client|purchasing)\b/i,
    sales: /業務|銷售|\bsales(?: rep)?\b/i,
    other: /貨代|物流商|船公司|\b(?:forwarder|carrier|broker)\b/i
  };
  const ship = /出貨|發貨|出廠|交運|大貨[^，,。]{0,18}寄出|\b(?:ship(?:ping|s|ped|ment)?|dispatch(?:es|ed|ing)?|ex[- ]?factory)\b/i;
  const exclude = /寄樣|送樣|修正樣|修訂樣|確認樣|產前樣|核樣|樣品|樣衣|打樣|首件|驗貨|驗收|檢驗|品檢|品管|返修|維修|重工|修理|交貨代|交給貨代|交倉|入倉|交櫃|裝櫃|開船|船期|到港|抵達|到貨|交貨日|完工|備妥|部分出貨|分批|\b(?:samples?|prototypes?|QC|QA|inspection|repairs?|rework|freight|forwarder|hand[- ]?off|handover|sail(?:s|ing)?|vessel|ETD|ETA|arriv\w*|deliver\w*|ready|completion|partial|split)\b/i;
  const firm = /確認|確定|承諾|保證|敲定|拍板|定案|確保|更正為|調整為|改成|改為|改至|改到|\b(?:confirm(?:s|ed)?|commit(?:s|ted)?(?: to)?|guarantee(?:s|d)?|firm|rescheduled (?:to|from)|will (?:ship|dispatch)|will be (?:shipped|dispatched))\b/i;
  const ask = /希望|期望|要求|想要|請求|盼|能否|可否|麻煩|請(?:於|在|安排|確認|工廠|廠方|供應商|出貨)|\b(?:want\w*|wish\w*|request\w*|ask\w*|would like|please|need\w*|can you|could you)\b/i;
  const estimate = /預計|預估|估計|暫訂|暫定|可能|爭取|盡量|最快|力拚|力拼|目標|計畫|計劃|大概|大約|試試|應該|有機會|\b(?:estimate\w*|forecast\w*|maybe|perhaps|expect\w*|tentative\w*|provisional\w*|target\w*|plan\w*|aim\w*|hope\w*|try|likely|probably|might|could|should|around|approx\w*|potential\w*)\b/i;
  const contingent = /如果|若|假如|如能|只要|要等|需先|須先|待(?:客戶|買家|包裝|核准|付款|訂金)|確認後|批准後|核准後|(?:確認|收到|完成|核准)[^，,。]{0,12}後|除非|前提|條件|取決於|視.{1,12}而定|才(?:能|可|會)|待.{1,15}(?:後|才能)|(?:收到|核准|完成|確認).{0,12}(?:之後|後才)|\b(?:if|unless|provided|providing|assuming|subject to|conditional|depends? on|contingent|pending (?:approval|payment|receipt)|once|after|upon)\b/i;
  const withdrawn = /取消|撤回|作廢|不算數|趕不上|來不及|無法如期|不能如期|延後|延期|推遲|延誤|不再有效|無法出貨|不能出貨|不會出貨|\b(?:withdraw\w*|withdrew|retract\w*|cancel\w*|void\w*|postpon\w*|delay\w*|no longer|won['’]t ship|cannot (?:make|ship|meet)|can['’]t (?:make|ship|meet)|on hold)\b/i;
  const uncertain = /尚未|未確認|未確定|尚待核准|還不確定|再回覆|尚無|無法保證|不會|未能|未獲|未有|尚需|要再|再看看|不敢|不知|未定案|之前再確認|沒(?:有)?確認|還沒|不(?:敢|能|確定|保證|承諾|確認)|無法|尚待|待確認|再確認|需(?:要)?確認|是否|待定|未定|不一定|等通知|再通知|再查|查排程|查一下|看看|查詢|確認中|沒有|並非|不是|未承諾|未出貨|未發貨|尚無定論|[?？]|\b(?:unconfirmed|not|never|no|cannot|can['’]t|won['’]t|don['’]t|isn['’]t|hasn['’]t|haven['’]t|check\w*|tbc|tbd|pending|whether|unsure|to be confirmed|will confirm|await\w*)\b/i;
  const actual = /已(?:經)?\s*(?:[於在][^，,。]{0,18})?(?:出貨|發貨|出廠|寄出)|出貨完畢|出貨完成|已完成出貨|出貨了|實際出貨日|\b(?:shipped|dispatched)\b/i;
  const revision = /改(?:為|至|到|期|成)|更正|取代|重新確認|最新|更新|改口|\b(?:instead|now|revised|replaces?|reschedul\w*|moved to|correction|updated)\b/i;
  const transition = /^(?:但|且|不過|然而|另|今早|今天|今日|稍後|隨後|目前|現已|昨天|昨日|本批|大貨|確定|確認|取消|撤回|改|更正|最新|(?:but|however|and|today|now|then|instead|update|correction|confirm\w*|cancel\w*|bulk)\b)/i;
  const header = /^(?:from|寄件人|發件人|來自)\s*[:：]/i;

  function role(text) {
    const found = Object.entries(speakerNames).map(([name, re]) => [name, text.search(re)])
      .filter(([, pos]) => pos >= 0).sort((a, b) => a[1] - b[1]);
    if (!found.length) return 'unknown';
    const [name, pos] = found[0];
    // An addressee or a request for confirmation does not establish authorship.
    if (/(?:寄給|收件人|請|問|催|要求|向|等|待|由於|給|(?:dear|to|ask|asked|waiting for|please|contact)\s+(?:the\s+)?)\s*[:：]?\s*$/i.test(text.slice(0, pos))) return 'unknown';
    return name;
  }

  function pieces(line) {
    const result = [];
    for (const part of line.match(/[^。！？!?；;]+(?:[。！？!?；;]+|[.](?=\s|$)|$)/g) || []) {
      const sentences = part.split(/(?<!\b(?:Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec))(?<=\.)\s+/i);
      for (const sentence of sentences) {
        let buffer = '';
        for (const piece of sentence.split(/(?<=[,，、])\s*|\s+(?=(?:but|however)\b)|(?=但(?:是)?(?:今日|今早|取消|廠方|工廠|改|本批|大貨))/i)) {
          const s = piece.trim();
          if (!s) continue;
          const actor = role(s);
          const split = buffer && (
            (actor !== 'unknown' && !contingent.test(buffer) && !contingent.test(s) && (ship.test(buffer) || ask.test(buffer) || withdrawn.test(buffer) || exclude.test(buffer))) ||
            (transition.test(s) && !contingent.test(buffer) && !contingent.test(s) && (ship.test(buffer) || withdrawn.test(buffer) || exclude.test(buffer))) ||
            (withdrawn.test(buffer) && (ship.test(s) || firm.test(s))) ||
            (withdrawn.test(s) && ship.test(buffer) && !contingent.test(s)) ||
            (exclude.test(buffer) && ship.test(s) && !exclude.test(s))
          );
          // Keep a single sample update together with its undated approval note.
          const sampleNote = exclude.test(buffer) && /^大貨/.test(s) && /核樣/.test(s) && !ship.test(s) && !withdrawn.test(s);
          if (split && !sampleNote) { result.push(buffer.trim()); buffer = ''; }
          if (buffer) {
            const start = sentence.indexOf(buffer) + buffer.length;
            buffer += sentence.slice(start, sentence.indexOf(s, start));
          }
          buffer += s;
        }
        if (buffer.trim()) result.push(buffer.trim());
      }
    }
    return result;
  }

  function identify(text) {
    const fields = { sku: new Set(), batch: new Set(), order: new Set() };
    let mixed = /另(?:一|外一)(?:批|款|單)|下(?:一)?批|不同(?:批|款)|第二批|分批|\b(?:another|other|next|second|different|multiple|split)\s+(?:lots?|batches|batch|orders?|SKUs?)\b/i.test(text);
    const tags = /(\bSKU(?:s)?\b|品號|料號|款號|\b(?:lot|batch)\b|批號|批次|\b(?:PO|order)\b|訂單(?:編號|號)?)(?:\s*(?:no\.?|number|ID))?[\t ]*[:：#=]?[\t ]*([a-z0-9][a-z0-9_.-]*)/ig;
    for (const match of text.matchAll(tags)) {
      const [, tag, id] = match;
      if (/^(?:is|was|will|has|shipped|ship|shipping|can|on|of|the|to|confirmed|for|and|ready|date|by|in|from)$/i.test(id)) continue;
      const key = /sku|品號|料號|款號/i.test(tag) ? 'sku' : /lot|batch|批/i.test(tag) ? 'batch' : 'order';
      fields[key].add(id.replace(/\.$/, ''));
      if (/^\s*(?:[/+&、]|[,，]\s*[A-Z0-9-]*\d|(?:and|or)\s+[A-Z0-9-]*\d)/i.test(text.slice(match.index + match[0].length))) mixed = true;
    }
    // Unlabelled style codes use two uppercase letters followed by three digits,
    // or a hyphen and two or three digits. Preserve leading zeroes exactly.
    const bareStyle = /(?<![\w.@-])[A-Z]{2}(?:\d{3}|-\d{2,3})(?![\w@-]|\.\w)/g;
    for (const match of text.matchAll(bareStyle)) {
      const id = match[0];
      if (/^(?:PO|QA|QC|FY|ID|SS|AW|FW)/.test(id) || fields.batch.has(id) || fields.order.has(id)) continue;
      if (/(?:tracking|invoice|container|ref|單號|批別|發票|貨櫃)\s*[:：#=]?\s*$/i.test(text.slice(Math.max(0, match.index - 32), match.index))) continue;
      fields.sku.add(id);
    }
    for (const values of Object.values(fields)) if (values.size > 1) mixed = true;
    const single = set => set.size === 1 ? [...set][0] : '';
    return { sku: single(fields.sku), batch: single(fields.batch), mixed };
  }

  function classify(s, speaker, date, ambiguous) {
    const shipping = ship.test(s);
    if (exclude.test(s)) return 'excluded';
    if (speaker === 'buyer' || speaker === 'sales') {
      return shipping && (ask.test(s) || (date && !firm.test(s) && !withdrawn.test(s))) ? 'wish' : 'pending';
    }
    if (speaker !== 'factory') return 'pending';
    if (/[?？]|是否|能否|可否|請確認|請問|\b(?:please|can you|could you|whether)\b/i.test(s)) return 'pending';
    if (contingent.test(s) && (shipping || date)) return 'conditional';
    // Confirmation of a buyer's schedule, a check-in date or a previous message
    // must not be upgraded to a new factory undertaking.
    if (/(?:買方|買家|客戶|業務|採購|\b(?:customer|buyer|sales|client)\b).{0,14}(?:確認|確定|要求|希望|confirm|request|wish)/i.test(s)) return 'pending';
    if (/(?:會|將|再|準備|預定|打算).{0,12}確認|確認(?:包裝|訂金|款項|物料|付款|收到)|確認(?:了)?(?:出貨)?(?:需求|要求)|\b(?:confirm(?:s|ed)? (?:receipt|the request|the order)|confirm(?:s|ed)? on|will (?:re)?confirm|to confirm)\b/i.test(s)) return 'pending';
    if (date && /(?:再|將|才|會|要)?(?:確認|回覆|答覆|通知|討論|決定|檢查|評估|來信|收到|批准|核准)/.test(s.split(date).pop().trim().slice(0, 3))) return 'pending';
    if (withdrawn.test(s) && !/未取消|沒有取消|並未取消|\b(?:not|never)\s+(?:been\s+)?cancel/i.test(s)) return 'withdrawn';
    if (!shipping) return 'pending';
    if (estimate.test(s)) return 'estimate';
    if (uncertain.test(s) || ask.test(s)) return 'pending';
    if (ambiguous) return 'ambiguous';
    if (actual.test(s) && !/\b(?:will|to|would|can|shall|must|should|could)\s+(?:still\s+)?be\s+(?:shipped|dispatched)\b/i.test(s)) return 'shipped';
    if (!date || !firm.test(s)) return 'pending';
    if (/之前|以前|最晚|前後|以後|月底|下週|明天|後天|下周|\b(?:by|before|between|next|tomorrow|or|until|within|week of)\b/i.test(s)) return 'ambiguous';
    return 'confirmed';
  }

  function analyze(text) {
    const input = typeof text === 'string' ? text : '';
    const events = [];
    let speakerBlock = 'unknown', active = null, request = null, conflict = false;
    let inQuote = false;
    const visible = [];
    for (const [index, raw] of input.split(/\r\n?|\n/).entries()) {
      const line = raw.trim();
      if (/^(-+\s*(?:original message|forwarded message|原始郵件)|On .+ wrote:|在.+寫道[：:])/i.test(line)) inQuote = true;
      if (inQuote || /^>/.test(line)) continue;
      if (!line) { speakerBlock = 'unknown'; continue; }
      visible.push(line);
      const first = role(line);
      if (header.test(line) || /^(?:廠方|工廠|供應商|客戶|買家|業務|factory|supplier|sales|buyer|customer)\s*[:：]\s*$/i.test(line)) {
        speakerBlock = first;
        if (header.test(line) || !ship.test(line)) continue;
      } else if (first !== 'unknown') speakerBlock = 'unknown';
      if (/^(?:Subject|Sent|Date|To|Cc|主旨|日期|收件人|寄件日期)\s*[:：]/i.test(line)) continue;
      let local = speakerBlock;
      for (const source of pieces(line)) {
        const explicit = role(source);
        if (explicit !== 'unknown') local = explicit;
        const speaker = local;
        const body = source.replace(/(?:\b(?:sku|po|batch|lot|order)\b|批次|批號|品號|料號|訂單)\s*[:：#=]?\s*[A-Za-z0-9_.-]*\d[A-Za-z0-9_.-]*/ig, ' ').replace(/^\s*[\[【(]?\d{1,4}[-/.]\d{1,2}(?:[-/.]\d{1,2})?(?:\s+\d\d?:\d\d)?[\]】)]?\s*(?=(?:工廠|廠方|供應商|業務|買家|客戶|factory|buyer|sales|supplier))/i, '');
        const dates = [...body.matchAll(datePattern)].map(m => m[0].trimEnd());
        // An explicit "from X to Y" revision has a unique replacement.
        const amended = dates.length === 2 && dates.every(validDate) &&
          /(?:改為|改至|改成|改到|更正為|調整為|\b(?:rescheduled|moved|changed)\b.+\bfrom\b)/i.test(body) &&
          /(?:改為|改至|改成|改到|更正為|調整為|\bto\b)\s*$/i.test(body.slice(0, body.lastIndexOf(dates[1])));
        const date = amended ? dates[1] : dates.length === 1 && validDate(dates[0]) ? dates[0] : '';
        if (!dates.length && !ship.test(body) && !withdrawn.test(body) && !uncertain.test(body) && !exclude.test(body) && !estimate.test(body) && !contingent.test(body) && !revision.test(body)) continue;
        const ambiguous = (dates.length > 0 && !date) || /(?:\d|日)\s*(?:[~～至或、–]|\s+-\s*\d)/.test(body);
        let action = classify(body, speaker, date, ambiguous);
        // A conditional sentence can wrap to a second line in a pasted email.
        const previous = events[events.length - 1];
        if (action === 'confirmed' && previous && previous.line === index &&
            /[,，:：]$/.test(previous.source) && contingent.test(previous.source)) action = 'conditional';
        const event = { source, speaker, action, date, condition: action === 'conditional' ? (contingent.test(body) ? source : previous.source) : '', line: index + 1 };
        events.push(event);
        if (action === 'excluded') continue;
        if (action === 'wish') { request = event; continue; }
        if (speaker !== 'factory') {
          if (speaker === 'unknown' && (ship.test(body) || withdrawn.test(body) || revision.test(body) || contingent.test(body))) {
            if (active && active.action === 'confirmed') conflict = true;
            active = event;
          }
          continue;
        }
        if (action === 'withdrawn' || revision.test(body) || amended) conflict = false;
        if (action === 'confirmed' && active && active.action === 'confirmed' && active.date !== date && !revision.test(body) && !amended) conflict = true;
        if (action === 'pending' && active && !ship.test(body) && !dates.length && !revision.test(body) &&
            ['withdrawn','conditional','estimate','shipped'].includes(active.action)) continue;
        active = event;
      }
    }
    const { sku, batch, mixed } = identify(visible.join('\n'));
    const chosen = active || request;
    const code = mixed ? 'scope' : conflict ? 'ambiguous' : chosen ? chosen.action : 'pending';
    const status = ['scope', 'ambiguous'].includes(code) ? 'pending' : code;
    const [reason, reasonEn, next, nextEn] = copy[code];
    return { status, date: status === 'confirmed' ? active.date : '', requested: !mixed && request ? request.date : '',
      sku, batch, evidence: mixed ? '' : chosen ? chosen.source : events.length ? events[events.length - 1].source : '',
      events, reason, reasonEn, next, nextEn };
  }

  return { analyze, samples };
});
