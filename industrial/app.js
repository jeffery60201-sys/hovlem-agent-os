// SPDX-License-Identifier: MIT
(function(){
  'use strict';
  const by=id=>document.getElementById(id);
  const many=key=>Array.from(document.querySelectorAll('[data-'+key+']'));
  const set=(id,v)=>{by(id).textContent=v;};
  const APIs=[globalThis.DrawingCase,globalThis.InspectCase,globalThis.OrderCase,globalThis.KnowledgeCase];
  const pages=[
    {role:'估價人員　/　圖面變更',title:'能沿用去年的單價嗎？',labels:['同版補單','改孔徑與公差','缺少材質'],headers:['欄位','歷史 A 版','本次需求','比對'],
     research:'請估價人員拿出最近一張改版圖。上次因為哪個欄位變動，需要重問加工費或檢驗費？',
     test:'同版補單只列參考價。改孔徑或公差就停止引用。缺材質要追問，不能沿用舊圖的資料。',
     future:'未來可從圖框抽取欄位，保留頁碼和位置讓人複核。此例只核對已輸入的規格，未識別原始圖檔。'},
    {role:'品保人員　/　量測紀錄',title:'差 0.01 mm 會怎麼判斷？',labels:['剛好上限','超出上限','漏測孔徑'],headers:['球標','範圍 mm','量測 mm','判斷'],
     research:'請品保指出球標如何對應量測表。碰到邊界值、缺測或超差時，現場由誰決定下一步？',
     test:'試輸入 11.95、12.05、12.0501 和空白。前兩個在名目範圍內，第三個超差，最後一個待補。',
     future:'未來可協助對應圖面球標與檢驗項目。檢驗方式和放行條件仍由品質人員依現場要求判定。'},
    {role:'接單人員　/　訂單檢核',title:'總數都是 500 件，還會錯嗎？',labels:['完全相符','料號數量錯置','重複匯入'],headers:['檢查項目','報價 Q-218','PO-782','核對'],
     research:'業務收到客戶更正版 PO，現在怎麼判斷是新單還是改單？哪些變更需要重新核價？',
     test:'總數正確但兩個料號各差 20 件時要攔下。同一筆已匯入的訂單即使完全相符也不能再建一次。',
     future:'可先用文件模型提出料號、數量與幣別，再經逐項校驗、人工覆核和防重檢查。本例未連 ERP。'},
    {role:'製程人員　/　文件追溯',title:'這個答案能追到哪一版文件？',labels:['現行條文','指定舊版','找不到依據'],headers:['條文','版次','主題','狀態'],
     research:'操作員查到兩個不同公差時，平常怎麼確認適用版本？一份舊文件會在哪裡被誤用？',
     test:'查 P-20 B 版孔徑應顯示現行條號。改查 A 版只提示核對版本。沒有粗糙度資料時不應推測數值。',
     future:'先以料號、版次和主題篩選條文，再考慮加入語意檢索。這裡只支援範例關鍵字，直接顯示文件原文。'}
  ];
  const tabs=many('page'),choices=many('scene'),inputs=many('mm');
  const statuses={hold:'暫停處理',review:'供人工覆核',missing:'需要補件'};
  const warn=/有變更|待補|不符|已匯入|超出|有誤|待確認|作廢/;
  let page=0,scene=1,last,description;
  function el(tag,value){const n=document.createElement(tag);n.textContent=value;return n;}
  function details(out) {
    last=out;
    by('result').dataset.status=out.status;
    set('badge',statuses[out.status]);set('headline',out.title);set('reason',out.reason);set('action',out.action);
    const cols=by('columns'), body=by('rows');
    cols.replaceChildren();body.replaceChildren();
    for(const label of pages[page].headers){const c=el('th',label);c.scope='col';cols.append(c);}
    for(const row of out.rows){
      const tr=el('tr','');if(warn.test(row[3]))tr.className='warn';
      row.forEach((v,i)=>{const c=el(i?'td':'th',v);if(!i)c.scope='row';tr.append(c);});
      body.append(tr);
    }
    if(!out.rows.length){const tr=el('tr',''),c=el('td','沒有可顯示的對應條文');c.colSpan=4;tr.append(c);body.append(tr);}
  }
  function renderDrawing(){
    const q=APIs[0].samples[page===1?1:scene];
    const radius=q.hole*1.7;
    by('hole').setAttribute('r',String(radius));
    by('oldHole').setAttribute('visibility',page===0&&scene!==0?'visible':'hidden');
    by('holeSide').setAttribute('d','M'+(236-radius)+' 275v27.2M'+(236+radius)+' 275v27.2');
    by('leader').setAttribute('d','M'+(236+radius/Math.SQRT2)+' '+(153-radius/Math.SQRT2)+'L286 104H381');
    set('revision','REV '+q.revision);set('material',q.material||'材質待確認');
    set('holeLabel','Ø'+q.hole+' ±'+q.tolerance.toFixed(2));
    set('caption',page===1?'球標 01–04 對應四個量測欄位。圖上為標稱尺寸，實測值請在上方修改。':
      scene===0?'歷史條件為 500 件，單價 US$4.80。這筆價格未重新核准。':'虛線為舊孔徑 Ø10，實線為新版 Ø12。圖面是依範例欄位繪製的示意圖。');
  }
  function documents(out){
    const d=by('orders');d.replaceChildren();
    d.append(el('small','ORDER CHECK　 /　 客戶採購單'),el('h3','PO-782'));
    const look=name=>out.rows.find(r=>r[0]===name);
    for(const name of ['P-20 數量','P-21 數量','總數量','文件總價']){
      const r=look(name),line=el('div','');line.className='line';
      line.append(el('span',name),el('strong',r[2]),el('small','原報價 '+r[1]));d.append(line);
    }
    const amount=APIs[2].sample(scene);
    const delta=(amount.po.totalCents-amount.quote.totalCents)/100;
    d.append(el('p',delta===0?'與核准報價無價差':'與報價差額　+ US$'+delta.toFixed(2)));
    set('caption','獨立訂單情境。Q-218 已按兩種料號重新核價，與前一案例的歷史單價分開。');
  }
  function active(list,n){list.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===n)));}
  function show(p,s){
    clearShare();
    page=p;scene=s;const data=pages[p];description=data.labels[s];
    active(tabs,p);active(choices,s);choices.forEach((b,i)=>{b.textContent=data.labels[i];});
    for(const k of ['role','title','research','test','future'])set(k,data[k]);
    by('part').hidden=p>1;by('edit').hidden=p!==1;by('orders').hidden=p!==2;by('docs').hidden=p!==3;
    const out=APIs[p].get(s);
    if(p<2)renderDrawing();
    if(p===1)inputs.forEach((x,i)=>{x.value=out.rows[i][2]==='—'?'':out.rows[i][2];});
    if(p===2)documents(out);
    if(p===3){
      by('query').value=APIs[p].samples[s];
      description=by('query').value;
      set('caption','支援範例中的關鍵字，搜尋結果為示例條文，不代表任何工廠的正式規範。');
    }
    details(out);
  }
  function query(){
    clearShare();
    active(choices,-1);description=by('query').value.trim().slice(0,160);
    details(APIs[3].search(description));
  }
  function preset(){return '#'+(page+1)+'-'+(scene+1);}
  function restore(){
    const parts=/^#([1-4])-([1-3])$/.exec(globalThis.location?.hash||'');
    if(parts)show(Number(parts[1])-1,Number(parts[2])-1);
    else show(0,1);
  }
  function choose(p,s){
    show(p,s);
    if(!globalThis.location||location.hash===preset())return;
    try {history.pushState(null,'',preset());}
    catch {location.hash=preset();}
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
    const url='https://jeffery60201-sys.github.io/hovlem-agent-os/industrial/'+preset();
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
  tabs.forEach((b,i)=>b.addEventListener('click',()=>choose(i,i===3?0:1)));
  choices.forEach((b,i)=>b.addEventListener('click',()=>choose(page,i)));
  inputs.forEach(x=>x.addEventListener('input',()=>{
    clearShare();
    active(choices,-1);description='自訂量測';details(APIs[1].evaluate(inputs.map(y=>y.value)));
  }));
  by('lookup').addEventListener('click',query);
  by('query').addEventListener('input',query);
  by('query').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing)query();});
  by('save').addEventListener('click',()=>{
    const p=pages[page];
    const text=['HOVLEM　/　虛構資料，僅供教學',p.role,p.title,description,'',last.title,last.reason,last.action,'',
      p.headers.join('　'),...last.rows.map(r=>r.join('　')),'','本紀錄不代表核價、下單或放行。'].join('\r\n');
    const link=document.createElement('a');
    link.href=URL.createObjectURL(new Blob(['\ufeff',text],{type:'text/plain;charset=utf-8'}));
    link.download='HOVLEM-review-0'+(page+1)+'.txt';
    document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),2000);
  });
  globalThis.addEventListener?.('hashchange',restore);
  restore();
})();
