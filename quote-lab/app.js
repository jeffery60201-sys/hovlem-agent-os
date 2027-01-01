// SPDX-License-Identifier: MIT
(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const all=q=>[...document.querySelectorAll(q)];
  const set=(id,value)=>{$(id).textContent=value;};
  const el=(tag,text,cls='')=>{
    const n=document.createElement(tag);n.textContent=text;n.className=cls;return n;
  };
  const fmt=n=>Number.isSafeInteger(n)?n.toLocaleString('en-US'):'—';
  const money=c=>Number.isSafeInteger(c)?'US$'+Math.floor(c/100).toLocaleString('en-US')+'.'+String(c%100).padStart(2,'0'):'—';
  const {sample,review,search}=globalThis.QuoteLab;
  const scenarios={base:sample,cent:sample.replace('6480.00','6480.01'),
    old:sample.replace('Revision: B','Revision: A').replace('LEDs: 2','LEDs: 1')};
  const lines={format:['id','unitCents','totalCents'],revision:['sku','revision','leds'],quantity:['quantity'],
    terms:['terms'],amount:['quantity','unitCents','totalCents'],timing:['leadDays']};
  const question='LT-12 到倉要預留幾天？';
  let days=45,current;
  function source(d){return d.id+'　'+d.section+'　'+d.title;}
  function calculate(){
    const raw=$('raw').value;
    const variant=Object.keys(scenarios).find(k=>scenarios[k]===raw);
    for(const b of all('[data-case]'))b.setAttribute('aria-pressed',String(variant===b.dataset.case));
    for(const b of all('[data-days]'))b.setAttribute('aria-pressed',String(days===Number(b.dataset.days)));
    set('inputMode',variant==='base'?'OCR 文字 · 可編輯':'模擬改動 · 可編輯');
    set('copyState','');
    $('checks').replaceChildren();
    try {current=review({text:raw,warehouseDays:days});}
    catch(err){
      current=null;
      set('badge','等待文字');set('advice',err.message);set('draft','請先核對輸入。');
      for(const id of ['math','sum','arrival','delta','factory','route','due','count'])set(id,'—');
      $('badge').classList.remove('good');$('copy').disabled=$('export').disabled=true;
      $('line').setAttribute('visibility','hidden');
      return;
    }
    const {quote,arrivalDays,transitDays,bufferDays,issues,checks,fields,citations,draft,status}=current;
    const good=status==='REVIEW';
    $('export').disabled=false;
    $('copy').disabled=!draft;
    $('badge').classList.toggle('good',good);
    $('delta').classList.toggle('good',bufferDays!==null&&bufferDays>=0);
    set('badge',good?'待人工覆核':'暫停 · '+issues.length+' 項');
    set('math',fmt(quote.quantity)+' × '+money(quote.unitCents));
    set('sum',money(current.computedTotalCents));
    set('arrival',arrivalDays?'預計第 '+arrivalDays+' 天到倉':'到倉日待確認');
    set('delta',bufferDays===null?'待補資料':bufferDays<0?'晚 '+(-bufferDays)+' 天':bufferDays===0?'無緩衝':'緩衝 '+bufferDays+' 天');
    set('advice',good?'六項檢查通過。請業務核對原單、交期及報價有效日，確認後再回覆。':issues.join('\n'));
    set('factory','出廠 '+fmt(quote.leadDays)+' 天');
    set('route','運輸 '+transitDays+' 天');
    set('due','期限 '+days+' 天');
    $('line').setAttribute('visibility',arrivalDays?'visible':'hidden');
    if(arrivalDays){
      const factor=493/Math.max(50,days,arrivalDays);
      $('production').setAttribute('width',factor*quote.leadDays);
      $('transport').setAttribute('x',factor*quote.leadDays);
      $('transport').setAttribute('width',factor*transitDays);
      $('deadline').setAttribute('transform','translate('+(days*factor)+',0)');
    }
    set('count',(checks.length-issues.length)+' / '+checks.length+' 通過');
    for(const c of checks){
      const ref=citations.find(x=>x.id===c.source);
      const n=document.createElement('details');
      if(!c.pass)n.className='fail';
      const loc=lines[c.id].filter(k=>fields[k]).map(k=>fields[k].line).join('、');
      n.append(el('summary',(c.pass?'✓ ':'! ')+c.label),el('p',c.detail),
        el('p',loc?'原單文字第 '+loc+' 行':'未找到可用欄位'),el('p',source(ref)+' · '+ref.text,'ref'));
      $('checks').append(n);
    }
    set('draft',draft||'請先釐清報價差異，暫不產生英文草稿。');
    $('draft').lang=draft?'en':'zh-Hant';
  }
  function ask(){
    const target=$('answers');
    target.replaceChildren();
    try{
      const r=search({question:$('question').value,revision:$('revision').value});
      if(r.status!=='FOUND')target.append(el('b','沒有足夠依據'),el('p',r.answer));
      for(const d of r.citations)target.append(el('b',source(d)),el('p',d.text));
    }catch(err){target.append(el('p',err.message));}
  }
  function reset(){
    days=45;$('raw').value=sample;$('revision').value='B';$('question').value=question;
    calculate();ask();
  }
  for(const b of all('[data-case]'))b.addEventListener('click',()=>{$('raw').value=scenarios[b.dataset.case];calculate();});
  for(const b of all('[data-days]'))b.addEventListener('click',()=>{days=Number(b.dataset.days);calculate();});
  for(const b of all('[data-q]'))b.addEventListener('click',()=>{$('question').value=b.dataset.q;ask();});
  $('raw').addEventListener('input',calculate);
  $('reset').addEventListener('click',reset);
  $('ask').addEventListener('click',ask);
  $('revision').addEventListener('change',ask);
  $('question').addEventListener('input',()=>set('answers','按「查詢」查看這個問題的依據。'));
  $('question').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing)ask();});
  $('copy').addEventListener('click',async()=>{
    if(!current?.draft)return;
    const value=current.draft;
    try{await navigator.clipboard.writeText(value);if(current?.draft===value)set('copyState','已複製，尚未寄出。');}
    catch{if(current?.draft===value)set('copyState','請選取上方英文手動複製。');}
  });
  $('export').addEventListener('click',()=>{
    if(!current)return;
    const data={exercise:'LT-12',review:current};
    const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
    const a=document.createElement('a');
    a.href=url;a.download='LT-12-quote-review.json';document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),1500);
  });
  reset();
})();
