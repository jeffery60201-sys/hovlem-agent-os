// SPDX-License-Identifier: MIT
(function(){
  'use strict';
  const $=id=>document.getElementById(id);
  const write=(id,value)=>{$(id).textContent=value;};
  const el=(tag,value)=>{const n=document.createElement(tag);n.textContent=value;return n;};
  const labels={WAITING:'待接手',DONE:'完成',REVIEW:'待覆核',HOLD:'暫停',APPROVE:'已確認',
    REJECT:'退回',INVALIDATE:'資料更新',RETRY:'重查'};
  const modes={rules:'本機規則',replay:'AI 建議重播',error:'判讀失敗'};
  const scenarios={base:{},conditional:{intent:'conditional'},option:{intent:'option'},old:{fastRevision:'A'},
    low:{sellCents:700},failed:{major:3},short:{receivedA:688}};
  const titles=['確認買家的需求','比對規格與交期','核算毛利與報價','審查出貨前抽驗','核銷分批收貨'];
  let flow,state,view,busy=false;
  const current=()=>state.active?state.steps.findIndex(s=>s.role===state.active):4;
  function timeline(){
    write('revision','第 '+state.version+' 版 · 最新在上');
    $('timeline').replaceChildren(...state.events.slice().reverse().map(e=>{
      const li=document.createElement('li');
      const action=el('b',labels[e.event]);
      if(['HOLD','REJECT'].includes(e.event))action.className='attention';
      const deltas=e.changes?e.changes.map(c=>c.field+' '+c.before+' → '+c.after).join('、'):'';
      li.append(el('span','#'+e.seq),el('b',state.steps.find(s=>s.role===e.role).name),action,
        el('p',deltas||e.detail));
      return li;
    }));
    $('timeline').scrollTop=0;
  }
  function drawStep(){
    const step=state.steps[view];
    $('steps').replaceChildren(...state.steps.map((s,i)=>{
      const btn=document.createElement('button');
      btn.className='step '+s.status;
      btn.setAttribute('aria-pressed',String(i===view));
      btn.append(el('em','0'+(i+1)),el('b',s.name),el('span',labels[s.status]));
      btn.addEventListener('click',()=>{
        if(busy)return;
        view=i;drawStep();$('steps').children[i].focus({preventScroll:true});
      });
      return btn;
    }));
    write('stage','0'+(view+1)+' / 05　'+step.name+'　·　'+labels[step.status]);
    write('title',titles[view]);
    write('source',modes[step.source]||'尚未執行');
    write('summary',step.summary||'上一步完成並通過必要覆核後，才會在這裡顯示交接內容。');
    $('facts').replaceChildren(...(step.details||[]).flatMap(d=>[el('dt',d.label),el('dd',d.value)]));
    $('letter').hidden=!step.draft;
    write('audience',step.draftFor||'');write('draft',step.draft||'');write('feedback','');
    $('inspect').open=false;$('inspect').hidden=!step.packet;
    write('packet',step.packet?JSON.stringify({source:step.source,packet:step.packet,
      choice:step.choice,rule:step.expected,status:step.status,approvedAt:step.approvedAt,
      handoff:step.handoff},null,2):'');
    const focus=state.steps[current()],receipt=focus.role==='logistics';
    const cmd=decision(focus);
    write('marker',cmd[0]);write('headline',cmd[1]);write('explain',cmd[2]);write('go',cmd[3]);
    $('decline').hidden=view!==current()||state.status!=='REVIEW';
    write('tip',focus.role==='sales'?'保留原單，先核對英文來信。只有買家正式確認後才會向工廠詢價。':
      state.input.fastRevision==='A'?'Q-1048 雖然比較快，卻是 A 版單燈。點「採購」查看規格差異。':
      focus.role==='sourcing'?'最快的合格報價也需要 43 天到倉。試著跟買家確認能否調整期限。':
      receipt?'短收時，先看 GR-02 如何排除重送，再補登 GR-03。只有實際補收才會結案。':
      focus.role==='quality'?'切換到「驗貨異常」，看看第 3 件重大不良如何擋下出貨。切換情境會開始新演練。':
      '切換 45 天和 50 天，再點「採購」。交期多 5 天，符合條件的最低成本會少 US$180。');
    $('more').href=receipt?'../receipts/index.html':'../quote-lab/index.html';
    write('more',receipt?'獨立試算分批收貨 →':'查看報價核對工具 →');
  }
  function decision(focus){
    if(view!==current())return ['查看交接','正在查看'+state.steps[view].name,
      '切回目前進度後才能操作。查看紀錄不會變更審核結果。','返回'+focus.name+'進度'];
    if(state.status==='COMPLETE')return ['05 / 05　已結案','1,200 件全部收齊',
      '已通過兩次人工覆核。可下載本次交接紀錄，或改跑短收情境。','開始新演練 · 短收 12 件'];
    if(state.status==='REVIEW')return focus.role==='pricing'?
      ['人工覆核　01 / 02','這筆報價可以交給買家嗎？','核對成本、交期和英文草稿。確認後，模擬買家下單並交給品管。','確認報價，模擬買家下單']:
      ['人工覆核　02 / 02','這批貨可以放行嗎？','確認抽驗結果與報告編號。放行後，物流會核對兩批收貨和一筆重送。','確認驗貨，模擬出貨'];
    if(focus.choice!==focus.expected)
      return ['暫停交接','判讀結果需人工核對',focus.summary+' 請先下載紀錄，保留分歧。','重新開始預設演練'];
    if(focus.rejected)
      return ['暫停交接','需要重新覆核',focus.summary,'重新執行'+focus.name+'檢查'];
    const labels={
      sales:'模擬買家正式確認 B 版',
      sourcing:state.input.fastRevision==='A'?'取得 B 版報價，改用 45 天':'模擬買家同意 45 天到倉',
      pricing:'將單價調整為 US$8.75',
      quality:'模擬複驗 R'+(state.input.inspection+1)+' · 1 件重大、0 件致命',
      logistics:'模擬補收 '+(focus.handoff?.open||0)+' 件'
    };
    return ['暫停交接',focus.name+'需要補充資料',focus.summary,labels[focus.role]];
  }
  function start(name){
    flow=TradeTeam.create({input:{...TradeTeam.sample(),...scenarios[name]},recording:TeamTrial});
    $('case').value=name;$('why').selectedIndex=0;
  }
  function change(patch){
    flow.patch(patch);$('case').value='custom';
  }
  function next(){
    const focus=state.steps[current()];
    if(view!==current())return;
    if(state.status==='COMPLETE')return start('short');
    if(state.status==='REVIEW')return flow.approve(state.active,state.version);
    if(focus.choice!==focus.expected)return start('base');
    if(focus.rejected)return flow.retry();
    const updates={sales:{intent:'confirmed'},sourcing:{fastRevision:'B',warehouseDays:45},
      pricing:{sellCents:875},quality:{major:1,critical:0},logistics:{makeup:focus.handoff?.open}};
    change(updates[state.active]);
  }
  let unlock;
  async function run(action){
    if(busy)return;
    const previous=state;
    busy=true;write('notice','');
    const buttons=['go','reject','save','reset','case','days','price','copy'];
    buttons.forEach(id=>{$(id).disabled=true;});
    try{
      action();state=await flow.advance();$('go').hidden=false;
      view=current();$('days').value=String(state.input.warehouseDays);
      $('price').value=String(state.input.sellCents);
      drawStep();timeline();
      if(previous&&previous.active!==state.active&&globalThis.matchMedia?.('(max-width: 760px)').matches)
        $('steps').scrollIntoView({block:'start'});
    }catch{
      write('notice','無法更新這次演練。請重新開始，核對紀錄後再繼續。');
      $('go').hidden=true;$('decline').hidden=true;
    }finally{
      busy=false;
      buttons.forEach(id=>{$(id).disabled=false;});
      // The next action may be at the same screen position. Guard a second tap.
      clearTimeout(unlock);
      $('go').disabled=$('reject').disabled=true;
      unlock=setTimeout(()=>{$('go').disabled=$('reject').disabled=false;},600);
    }
  }
  $('case').addEventListener('change',()=>run(()=>start($('case').value)));
  $('reset').addEventListener('click',()=>run(()=>start('base')));
  $('days').addEventListener('change',()=>run(()=>change({warehouseDays:Number($('days').value)})));
  $('price').addEventListener('change',()=>run(()=>change({sellCents:Number($('price').value)})));
  $('go').addEventListener('click',event=>{if(!$('go').disabled&&!(event.detail>1))run(next);});
  $('reject').addEventListener('click',()=>{if(!$('reject').disabled)run(()=>flow.reject(state.active,state.version,$('why').value));});
  $('copy').addEventListener('click',async()=>{
    const draft=state.steps[view].draft;
    if(!draft)return;
    let result;
    try{await navigator.clipboard.writeText(draft);result='已複製草稿，尚未寄送。';}
    catch{result='請選取上方英文，手動複製。';}
    if(state.steps[view].draft===draft)write('feedback',result);
  });
  $('save').addEventListener('click',()=>{
    const payload=JSON.stringify({scope:'Synthetic exercise. Internal costs included. No external actions.',...state},null,2);
    const url=URL.createObjectURL(new Blob([payload],{type:'application/json'}));
    const a=document.createElement('a');
    a.href=url;a.download='LT-12-internal-v'+state.version+'.json';
    document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
  });
  run(()=>start('base'));
})();
