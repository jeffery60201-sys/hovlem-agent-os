// SPDX-License-Identifier: MIT
(function () {
  'use strict';
  const { start, step, note } = globalThis.RevisionCase;
  const byId = id => document.getElementById(id);
  const money = value => '$' + value.toLocaleString('en-US');
  const phases = document.querySelectorAll('[data-phase]');
  const windows = document.querySelectorAll('[data-days]');
  let state = start();

  function explain(s) {
    const [cedar,pine,moss] = s.rows;
    const current = s.rows.filter(r => r.current);
    if (!current.length) return '新規格多了一顆 LED。三份單燈報價只供查閱，即使延長交期也不能採用。';
    if (!s.best) {
      const earliest = Math.min(...current.map(r => r.days));
      return '同版報價最快第 ' + earliest + ' 天到貨，晚了 ' + (earliest - s.deadline) + ' 天。' +
        (current.length < s.rows.length ? '請其餘工廠先更新報價，確認能否趕上。' : '請工廠確認能否提早，再與買家討論交期。');
    }
    if (current.length < s.rows.length) {
      return '只有 ' + s.best.name + ' 更新到 ' + s.spec + ' 版。其餘兩家仍是單燈舊價，先追問新版成本，不把舊價列入排名。';
    }
    if (s.best.id === cedar.id) return 'Cedar 第 ' + cedar.days + ' 天到貨。Pine 單價較低，卻要多買 ' + pine.extra + ' 盞。Moss 單價最低，但晚了 ' + (-moss.daysLeft) + ' 天。';
    if (s.best.id === pine.id) return '只有 Pine 趕得上，但要多買 ' + pine.extra + ' 盞。先確認能否接受額外庫存。';
    return 'Moss 第 ' + moss.days + ' 天到貨，比同版 Cedar 少支出 US' + money(cedar.total - moss.total) + '。剩餘緩衝 ' + moss.daysLeft + ' 天，需先取得書面確認。';
  }

  function render(s) {
    const stale = s.decision === 'requote';
    const best = s.best;
    for (const button of phases) button.setAttribute('aria-pressed', String(button.dataset.phase === s.phase));
    for (const button of windows) button.setAttribute('aria-pressed', String(Number(button.dataset.days) === s.deadline));
    byId('decision').dataset.mode = s.decision;
    byId('tag').textContent = '需求 ' + s.spec + ' 版　·　' + s.deadline + ' 天　·　同版 ' + s.count + ' / ' + s.rows.length + ' 家　·　' + (s.reviewed ? '試算已核對' : stale ? '版本不符' : best ? '待人工覆核' : '交期不符');
    byId('winner').textContent = stale ? '保留舊價，請工廠重報' : best ? best.name : '沒有能準時到貨的供應商';
    byId('total').textContent = best ? 'US' + money(best.total) : '暫停選商';
    byId('reason').textContent = (s.cleared ? '條件已變更，前次覆核已失效。' : '') + explain(s);
    const body = byId('quotes');
    body.replaceChildren();
    for (const r of s.rows) {
      const tr = document.createElement('tr');
      const selected = r.id === best?.id;
      if (selected) tr.className = 'pick';
      const cells = [r.name + ' · ' + r.revision, '$' + r.price.toFixed(2), r.moq.toLocaleString('en-US'), r.units.toLocaleString('en-US'),
        money(r.freight) + ' + ' + money(r.setup), money(r.total), '第 ' + r.days + ' 天',
        !r.current ? '舊版參考' : selected ? (s.count === 1 ? '唯一同版' : '準時最低') : !r.eligible ? '晚 ' + (-r.daysLeft) + ' 天' : r.extra ? '多買 ' + r.extra + ' 盞' : '準時'];
      cells.forEach((v, i) => {
        const cell = document.createElement(i === 0 ? 'th' : 'td');
        if (i === 0) cell.scope = 'row';
        cell.textContent = v;
        tr.append(cell);
      });
      body.append(tr);
    }
    byId('math').textContent = best ?
      best.name + '　' + best.units.toLocaleString('en-US') + ' × $' + best.price.toFixed(2) + ' + ' + money(best.freight) + ' + ' + money(best.setup) + ' = US' + money(best.total)
      : stale ? '點「一家回價」看看不同版本同時存在時，哪些報價還能用。' : '試著將到貨期限調到 45 或 50 天。';
    byId('draft-title').textContent = s.count < s.rows.length ? '追問尚未更新的工廠' : best ? '向候選工廠確認條件' : '向工廠確認能否趕交期';
    byId('question').textContent = note(s);
    byId('review').disabled = !best || s.reviewed;
    byId('review').textContent = !best ? '目前無法覆核' : s.reviewed ? '已核對試算，待工廠確認' : '標記試算已核對';
  }

  const names = Array.from(phases,button=>button.dataset.phase);
  const days = Array.from(windows,button=>Number(button.dataset.days));
  function preset() {
    return '#'+(names.indexOf(state.phase)+1)+'-'+(days.indexOf(state.deadline)+1);
  }
  function restore(initial) {
    const hash=globalThis.location?.hash||'';
    // Native section anchors keep their previous selection when using Back or Forward.
    const section=/^#(top|demo|products|pilot)$/.test(hash);
    const parts=/^#([1-4])-([1-3])$/.exec(section ? globalThis.history?.state?.preset||preset() : hash);
    if(parts) {
      const phase=names[Number(parts[1])-1],deadline=days[Number(parts[2])-1];
      if(section&&!initial&&phase===state.phase&&deadline===state.deadline)return;
      state=start(phase,deadline);
    } else state=start();
    clearShare();
    render(state);
    if(initial&&parts&&!section)byId('demo').scrollIntoView?.();
  }
  // Use a fixed public origin and two allowlisted indexes, including for file:// demos.
  const field=document.getElementById('permalink'),feedback=document.getElementById('feedback');
  let shareAttempt=0;
  function clearShare(){
    shareAttempt++;
    field.hidden=true;
    field.value='';
    feedback.textContent='';
  }
  document.getElementById('share').addEventListener('click',async()=>{
    clearShare();
    const attempt=shareAttempt;
    const url='https://jeffery60201-sys.github.io/hovlem-agent-os/case/'+preset();
    try {
      await navigator.clipboard.writeText(url);
      if(attempt===shareAttempt)feedback.textContent='已複製預設情境連結。';
    } catch {
      if(attempt!==shareAttempt)return;
      feedback.textContent='請手動複製下方連結。';
      field.value=url;
      field.hidden=false;
      field.focus();
      field.select();
    }
  });

  function dispatch(type,value) {
    const previous=preset();
    state = step(state,{ type, value });
    render(state);
    if(type==='review')return;
    clearShare();
    if(!globalThis.location||location.hash===preset())return;
    try {
      if(/^#(top|demo|products|pilot)$/.test(location.hash))history.replaceState({preset:previous},'');
      history.pushState(null,'',preset());
    } catch {location.hash=preset();}
  }
  for (const b of phases) b.addEventListener('click', () => {
    if (state.phase !== b.dataset.phase) dispatch('phase',b.dataset.phase);
  });
  for (const b of windows) b.addEventListener('click', () => {
    if (state.deadline !== Number(b.dataset.days)) dispatch('deadline',Number(b.dataset.days));
  });
  byId('reset').addEventListener('click',()=>dispatch('reset'));
  byId('review').addEventListener('click',()=>dispatch('review'));
  globalThis.addEventListener?.('hashchange',()=>restore(false));
  restore(true);
})();
