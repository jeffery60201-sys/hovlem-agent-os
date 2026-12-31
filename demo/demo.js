// SPDX-License-Identifier: MIT
(() => {
  'use strict';
  const flow = globalThis.HovlemFlow;
  const byId = id => document.getElementById(id);
  const all = css => [...document.querySelectorAll(css)];
  const set = (id, text) => { byId(id).textContent = text; };
  const money = cents => (cents / 100).toLocaleString('en-US', {minimumFractionDigits:2, maximumFractionDigits:2});
  const qty = n => n.toLocaleString('en-US');
  const statusNames = {draft:'接單草稿', pending:'待覆核', approved:'已核准', synced:'ERP 庫存明細'};
  const original = flow.create();
  const originalTotal = flow.total(original);
  let state, firstAction, secondAction, started, finished, revision = 0;

  function restart() {
    state = original;
    for (const [sku, value] of [['P-20','320'], ['P-21','180']]) {
      state = flow.run(state, {type:'edit', sku, qty:value});
    }
    started = null;
    finished = null;
    byId('question').value = '重複 PO';
    byId('ask').value = '400';
    byId('rev').value = 'B';
    render();
    search();
    estimate();
  }

  function controls(head, hint, primary, alt, tone = 'good') {
    byId('feedback').className = 'callout ' + (state.error ? 'warn' : tone);
    set('result', state.error || head);
    set('hint', hint);
    firstAction = primary[1];
    set('primary', primary[0]);
    byId('primary').disabled = false;
    byId('secondary').hidden = !alt;
    secondAction = alt?.[1];
    set('secondary', alt?.[0] || '');
  }

  function render() {
    const {actor, status, rows, stock} = state;
    const done = status === 'synced', writer = actor === 'Jamie';
    const amount = flow.total(state);
    const step = Object.keys(statusNames).indexOf(status);
    set('work-title', statusNames[status]);
    set('actor', writer ? 'Jamie · 業務' : 'Morgan · 覆核');
    all('.stages li').forEach((li, i) => {
      li.className = i < step ? 'done' : i === step ? 'here' : '';
      if (i === step) li.setAttribute('aria-current','step');
      else li.removeAttribute('aria-current');
    });
    rows.forEach((row,i) => {
      const id = row.sku.slice(2);
      const field = byId('p'+id);
      if (field.value !== row.qty) field.value = row.qty;
      field.readOnly = !writer || status !== 'draft';
      const ok = flow.total({rows:[row]}) !== null;
      const diff = Number(row.qty) - Number(original.rows[i].qty);
      field.setAttribute('aria-invalid', String(!ok || diff !== 0));
      byId('d'+id).className = ok && !diff ? 'match' : 'different';
      set('d'+id,!ok ? '待補' : !diff ? '相符' : (diff>0?'+':'') + qty(diff));
      set('a'+id, ok ? money(row.unitCents * Number(row.qty)) : '—');
      set('s'+id, qty(stock[row.sku]));
    });
    set('qty', amount === null ? '待核對' : qty(rows.reduce((sum,r) => sum+Number(r.qty),0))+' 件');
    set('total', amount === null ? '—' : 'US$'+ money(amount));
    byId('editor').hidden = done;
    byId('ledger').hidden = !done;
    const problems = flow.issues(state);
    if (status === 'draft' && !writer) {
      controls('已退回業務', '原單和歷次覆核紀錄都已保留。', ['切回 Jamie','Jamie']);
    } else if (status === 'draft' && problems.length) {
      const delta = amount - originalTotal;
      const title = amount === null ? '件數格式有誤' : !delta ? '總額吻合，料號數量仍有差異'
        : '暫停送審 · ' + (delta>0?'多':'少') + ' US$' + money(Math.abs(delta));
      controls(title, amount === null ? '請輸入 1 至 1,000,000 的整數件數。' : '請逐筆更正件數，或直接套用買家原單。', ['套用原單數量','correct'],['試著送審','submit'],'warn');
    } else if (status === 'draft') {
      controls('明細與金額一致', '兩筆料號都相符。送審後將鎖定明細。',['送交覆核 →','submit'],['試算另一種錯單','alternate']);
    } else if (status === 'pending' && writer) {
      controls('已送審 · 等待第二人確認', 'Jamie 是建單人。請切換至 Morgan 查看同一張訂單。',['切換至 Morgan →','Morgan'],['試著自行核准','approve'],'review');
    } else if (status === 'pending') {
      controls('請核對兩筆料號與總額', '核准後還要再確認送出，才會扣減模擬庫存。',['核准訂單 →','approve'],['退回業務','reject'],'review');
    } else if (status === 'approved') {
      controls('Morgan 已核准', '目前庫存為 P-20 共 1,000 件、P-21 共 800 件。',['送到模擬 ERP →','sync']);
    } else if (done) {
      controls(state.notice || '庫存已更新', '訂單只扣庫一次。可下載本次操作紀錄。',['重送測試','sync'],['下載紀錄 ↓','save']);
    }
    const entries = state.log.slice().reverse().map(line => {
      const item = document.createElement('li');
      item.textContent = line;
      return item;
    });
    byId('log').replaceChildren(...entries);
    byId('log').scrollTop = 0;
  }

  function act(type, fields={}) {
    if (type === 'save') return save();
    if (!type) return;
    if (started === null) started = Date.now();
    if (type === 'correct' || type === 'alternate') {
      const values = type === 'correct' ? ['300','200'] : ['251','252'];
      state.rows.forEach(({sku},i) => { state = flow.run(state,{type:'edit',sku,qty:values[i]}); });
      state.log.push(type === 'correct' ? 'Jamie 套用買家原單數量。' : 'Jamie 測試總額相同、料號件數不同的草稿。');
    } else {
      const role = type === 'Jamie' || type === 'Morgan';
      const action = role ? {type:'switch',actor:type} : {type,...fields};
      const previous = state.status;
      state = flow.run(state,action);
      if (role) state.log.push('切換為 ' + type + '。');
      if (state.error) state.log.push('已阻擋 · ' + state.error);
      if (previous === 'synced' && type === 'sync') state.log.push('重送 PO-782，庫存未再次扣減。');
      if (type === 'edit' && !state.error && !flow.issues(state).length) state.log.push('Jamie 手動核對完成。');
    }
    if (state.status === 'synced' && finished === null) finished = Date.now();
    render();
  }

  function estimate() {
    const q = flow.quote(byId('ask').value,byId('rev').value);
    set('estimate', q.unitCents === null ? '暫不估價' : 'US$'+money(q.unitCents)+' / 件　共 US$'+money(q.totalCents));
    set('basis', q.message);
  }

  async function search() {
    const id = ++revision;
    const question = byId('question').value.trim();
    const {citations} = await globalThis.HovlemSearch.answer({question,documents:globalThis.HovlemDocuments});
    if (id !== revision) return;
    const first = citations[0];
    set('citation', first ? first.title + ' · ' + first.section : '查無足夠依據');
    set('excerpt', first ? first.excerpt : '核對料號與版次，或請文件負責人提供正確條文。');
  }

  function save() {
    const cents = flow.total(state);
    const lines = ['HOVLEM · PO-782 · 虛構資料 / 瀏覽器演練','階段　'+statusNames[state.status],
      '原單　P-20 × 300、P-21 × 200，合計 US$2,540.00',
      '初始草稿　P-20 × 320、P-21 × 180，多計 US$6.00',
      '本次明細'];
    for (const row of state.rows) {
      const ok = flow.total({rows:[row]}) !== null;
      lines.push(row.sku + ' × ' + (ok ? row.qty : '待補') + '　模擬庫存 ' + state.stock[row.sku]);
    }
    lines.push('合計　' + (cents === null ? '待核對' : 'US$'+money(cents)), ...flow.issues(state));
    if (finished !== null) lines.push('從首次訂單操作到首次同步約 ' + Math.max(0, (finished-started)/1000).toFixed(1) + ' 秒，包含停留時間。');
    lines.push('', '依操作順序', ...state.log.map((s,i) => (i+1)+'. '+s), '', '教學紀錄。未連接實際 ERP，時間不代表客戶效益。');
    const url = URL.createObjectURL(new Blob(['\uFEFF'+lines.join('\r\n')],{type:'text/plain;charset=utf-8'}));
    const a = document.createElement('a');
    a.href=url;
    a.download='HOVLEM-PO-782.txt';
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }

  byId('primary').addEventListener('click',()=>act(firstAction));
  byId('secondary').addEventListener('click',()=>{act(secondAction);if(byId('secondary').hidden)byId('primary').focus();});
  byId('reset').addEventListener('click',restart);
  byId('save').addEventListener('click',save);
  original.rows.forEach(({sku})=>{
    const input=byId('p'+sku.slice(2));
    input.addEventListener('input',()=>act('edit',{sku,qty:input.value}));
  });
  byId('ask').addEventListener('input',estimate);
  byId('rev').addEventListener('change',estimate);
  all('[data-ask]').forEach(b=>b.addEventListener('click',()=>{
    byId('ask').value=b.dataset.ask;
    estimate();
  }));
  all('[data-question]').forEach(b=>b.addEventListener('click',()=>{
    byId('question').value=b.dataset.question;
    search();
  }));
  byId('search').addEventListener('click',search);
  byId('question').addEventListener('input',()=>{
    revision++;
    set('citation','按 Enter 或查詢更新結果');
    set('excerpt','');
  });
  byId('question').addEventListener('keydown',e=>{if(e.key==='Enter' && !e.isComposing) search();});
  restart();
})();
