// SPDX-License-Identifier: MIT
(function(){
  'use strict';
  const $=id=>document.getElementById(id);
  const put=(id,value)=>{$(id).textContent=value;};
  const elem=(tag,value='',css='')=>{
    const n=document.createElement(tag);n.textContent=value;n.className=css;return n;
  };
  const number=n=>n.toLocaleString('en-US');
  const usd=n=>n==null?'—':'$'+(n/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
  const params=new URLSearchParams(location.search);
  let en=params.get('lang')==='en';
  let index=Math.max(0,CartonCases.findIndex(c=>String(c.id)===params.get('case')));
  let edit=null, answer=null, fault=false;
  const scenario=()=>CartonCases[index];
  const request=()=>edit||{qty:scenario().qty,days:scenario().days};
  const tr=(zh,english)=>en?english:zh;
  const vendor=id=>id==='HOLD'?tr('暫停','Hold'):tr(id+' 廠','Supplier '+id);
  const choices=['A','B','HOLD'];
  function summary(s){
    return [s.qty==null?tr('數量待確認','Unconfirmed quantity'):tr(number(s.qty)+' 件',number(s.qty)+' units'),
      vendor(s.choice),s.totalCents===null?tr('不計價','No total'):usd(s.totalCents)].join(' · ');
  }
  function supplier(s){
    const block=elem('article','','offer'),row=elem('div','','row'),dl=elem('dl','','tiers');
    row.append(elem('h3',vendor(s.id)),elem('span',tr('第 '+s.arrival+' 天到倉','Arrives day '+s.arrival)));
    const low=number(s.moq)+'–'+number(s.threshold-1),high=number(s.threshold)+'+';
    for(const [range,cents] of [[low,s.base],[high,s.volume]]){
      const part=elem('div');
      part.append(elem('dt',range+tr(' 件',' units')),elem('dd',usd(cents)));
      dl.append(part);
    }
    block.append(row,dl,elem('p',tr('每箱 '+s.pack+' 件','Pack of '+s.pack)+' · MOQ\u00a0'+s.moq,'pack'));
    return block;
  }
  function rowEvidence(r,checked){
    const {qty,days,choice}=checked;
    const status=!r.eligible?tr('暫停','On hold'):r.id===choice?tr('合格最低價','Lowest eligible'):tr('合格','Eligible');
    const item=elem('section','','check'+(r.eligible?'':' warn'));
    const heading=elem('div','','row');
    heading.append(elem('h3',vendor(r.id)+' · '+status),elem('b',usd(r.totalCents),'tag'));
    item.append(heading);
    if(qty===null){
      item.append(elem('p',tr('尚未取得確定數量，不能選用價格級距。','No confirmed release to use for pricing.')));
      return item;
    }
    if(r.reasons.includes('MOQ'))item.append(elem('p',tr('未達最低訂購量 '+r.moq+' 件。','Minimum order is '+r.moq+' units.')));
    if(r.reasons.includes('CARTON')){
      const extra=r.nextQty-qty;
      item.append(elem('p',number(qty)+' ÷ '+r.pack+' = '+Math.floor(qty/r.pack)+tr(' 箱，餘 ',' cartons + ')+qty%r.pack+tr(' 件',' units'),'math'));
      item.append(elem('p',tr('符合最低量和整箱的下一個數量是 '+number(r.nextQty)+' 件，多 '+number(extra)+' 件。須另獲買家同意。','The next full-carton quantity meeting MOQ is '+number(r.nextQty)+', '+number(extra)+' extra. A buyer must approve the change.')));
    }
    if(r.eligible){
      item.append(elem('p',r.cartons+' × '+r.pack+' = '+number(qty)+'　/　'+usd(r.unitCents)+tr(' 每件',' each'),'math'));
      item.append(elem('p',tr('第 '+r.arrival+' 天到倉，緩衝 '+(days-r.arrival)+' 天。','Arrival on day '+r.arrival+' leaves '+(days-r.arrival)+' days of buffer.')));
    }
    if(r.reasons.includes('DEADLINE'))
      item.append(elem('p',tr('到倉晚了 '+(r.arrival-days)+' 天。','Arrival misses the deadline by '+(r.arrival-days)+' days.')));
    if(r.unitCents!==null&&qty<r.threshold)
      item.append(elem('p',tr('本批的單價級距為 '+usd(r.unitCents)+'。'+usd(r.volume)+' 要一次下滿 '+number(r.threshold)+' 件。',
        'This release falls in the '+usd(r.unitCents)+' tier. '+usd(r.volume)+' requires at least '+number(r.threshold)+' units in one release.'),'muted'));
    return item;
  }
  function explanation(s){
    if(s.qty===null)return tr('買家尚未確定本次數量，先取得書面確認。','Ask for the confirmed release quantity before using a price break.');
    if(s.choice==='HOLD')return tr('沒有工廠能同時滿足數量、整箱和到倉要求。請確認可調整的條件。','Neither offer meets all quantity, packing and delivery requirements. Confirm what can change.');
    const best=s.rows.find(r=>r.id===s.choice);
    const alt=s.rows.find(r=>r.id!==s.choice);
    const math=number(s.qty)+' × '+usd(best.unitCents)+' = '+usd(s.totalCents)+tr('。','. ');
    if(alt.eligible)return math+tr('兩家都能交貨，差額 '+usd(alt.totalCents-s.totalCents)+'。','Both qualify. The difference is '+usd(alt.totalCents-s.totalCents)+'.');
    if(s.qty===500&&s.days>=44){
      const gap=usd(s.totalCents-s.qty*alt.volume);
      return math+tr('B 廠剛好 25 箱。A 廠需要買家同意多訂 4 件。若誤套 '+usd(alt.volume)+' 的大量價，會低估 '+gap+' 的採購成本。',
        'B fits exactly 25 cartons. A needs approval for four extra units. Using the '+usd(alt.volume)+' volume rate here would understate purchase cost by '+gap+'.');
    }
    return math+tr('只有這家符合本次條件。','Only this supplier meets the current requirements.');
  }
  function audit(){
    const input=request(), replay=scenario().ai;
    const check=edit?null:CartonRules.check(input,replay);
    const mismatch=check&&!check.match;
    put('auditTitle',tr('AI 建議與規則核對','AI recommendation check'));
    put('auditStatus',edit?tr('自訂條件 · 僅用規則','Custom · rules only'):
      mismatch?tr('判讀不一致 · 暫停','Mismatch · pause'):tr('三個欄位相符','All three fields match'));
    if(fault)put('auditStatus',tr('錯誤測試中 · 草稿暫停','Fault test · draft withheld'));
    $('auditStatus').className=mismatch||fault?'warn':'';
    put('auditText',edit?tr('數量或日期已變動，不沿用舊的 AI 回覆。','No saved response is reused after an edit.'):
      tr('本題 AI 重播　','Recorded answer  ')+summary(replay));
    $('fault').hidden=!!edit||!!mismatch;
    $('fault').setAttribute('aria-pressed',String(fault));
    const forecast=index===0;
    put('fault',fault?tr('結束錯誤測試','End test'):forecast?
      tr('模擬誤把預估量當成訂單','Test a forecast mistaken for an order'):
      tr('模擬總額錯誤','Test a wrong total'));
    $('diff').hidden=!fault;
    if(fault){
      const altered=forecast?{qty:3000,choice:'A',totalCents:1440000}:{...replay,totalCents:(replay.totalCents??0)+1};
      const problem=CartonRules.check(input,altered);
      const fields={qty:tr('數量','quantity'),choice:tr('決策','decision'),totalCents:tr('總額','total')};
      $('diff').replaceChildren(elem('b',tr('刻意輸入的錯誤範例，與原始重播分開。','Deliberate test input, separate from the original replay.')),
        elem('p',summary(altered)),elem('p',tr('已攔下草稿。核對不符的欄位為 ','Draft withheld. Mismatched fields — ')+problem.mismatches.map(key=>fields[key]).join(' / ')));
    }
    $('note').hidden=fault||!!mismatch;
    $('export').disabled=fault||!!mismatch;
    put('draft',$('note').hidden?'':CartonRules.buyerNote(input));
    put('copied','');
  }
  function reveal(){
    $('verdict').hidden=!answer;
    for(const id of choices)$(id).setAttribute('aria-pressed',String(id===answer));
    if(!answer){
      $('diff').replaceChildren();put('auditText','');put('decision','');put('why','');
      put('draft','');put('copied','');$('note').hidden=true;$('export').disabled=true;return;
    }
    const s=CartonRules.evaluate(request()),ok=answer===s.choice;
    $('feedback').parentElement.className='outcome'+(ok?'':' warn');
    put('feedback',(ok?tr('判斷正確','Correct'):tr('再看一次條件','Check the constraints'))+tr('　 /　你選了 ','  /  You picked ')+vendor(answer));
    put('decision',s.choice==='HOLD'?tr('暫停報價，先向買家確認','Hold and clarify with the buyer'):
      vendor(s.choice)+tr('　/　採購總額 ','  /  Purchase total ')+usd(s.totalCents));
    put('why',explanation(s));
    $('comparison').replaceChildren(...s.rows.map(r=>rowEvidence(r,s)));
    audit();
  }
  function render(){
    const c=scenario(),q=request();
    document.documentElement.lang=en?'en':'zh-Hant-TW';
    document.title=tr('採購決策室 · HOVLEM Carton Lab','Sourcing decisions · HOVLEM Carton Lab');
    const labels={
      source:['程式與測試 ↗','Code & tests ↗'],lang:['English','繁體中文'],choose:['情境','Case'],
      eyebrow:['美國線採購練習　 /　 虛構案例','EXPORT SOURCING　 /　 FICTIONAL CASE'],
      title:edit?['這批訂單該向誰採購？','Which supplier fits this release?']:
        index===0?['500 件試單，能用 3,000 件的價格嗎？','Can a 500-unit trial get the 3,000-unit price?']:[c.zh,c.en],
      from:edit?['自訂條件','CUSTOM REQUEST']:['美國買家來信','BUYER EMAIL'],
      instructions:['僅收整箱 · 不加量、不拆單 · 每批獨立計價','Full cartons only · No extras or splits · Price each release separately'],
      terms:['兩家報價 · USD / 件 · FOB Yantian','Offers · USD each · FOB Yantian'],
      modify:[$('params').hidden?'調整數量與期限':'收起設定',$('params').hidden?'Edit order':'Close editor'],
      qtyLabel:['確認數量 1–5,000','Units 1–5,000'],dayLabel:['到倉天數 1–90','Days 1–90'],
      apply:['套用條件','Apply'],restore:['還原來信','Reset'],
      ask:['哪個選擇符合條件且總價最低？','Which eligible offer costs less?'],
      privacy:['先選答案，再看整箱計算和 AI 判讀。此頁不會寄信或下單。','Choose first, then check the math and recorded AI answer. No messages or orders are sent.'],
      noteTitle:['給買家的英文草稿','Buyer draft for review'],copy:['複製草稿','Copy draft'],
      again:['下一個情境 →','Next case →'],export:['下載內部核對紀錄 ↓','Save internal review ↓'],
      scope:['本例使用虛構報價和原創 AI 提燈概念圖。12 封來信各有一筆已保存的 AI 建議，頁面以本機規則核對，英文草稿由範本產生。金額只含 FOB 貨款。','Fictional offers and an AI concept image. This page checks 12 recorded AI answers with local rules. Drafts use templates. Totals cover FOB goods only.'],
      desk:['試用多筆訂單工作台','Open Trade Desk'],method:['案例設計與測試','Method and tests']
    };
    for(const [id,pair] of Object.entries(labels))put(id,tr(...pair));
    $('lang').lang=en?'zh-Hant-TW':'en';
    $('next').setAttribute('aria-label',labels.again[Number(en)]);
    $('scenario').replaceChildren(...CartonCases.map((item,i)=>{
      const o=elem('option',String(i+1).padStart(2,'0')+' / 12　'+tr(item.zh,item.en));
      o.value=String(i);return o;
    }));
    if(edit){
      const custom=elem('option',tr('自訂數量與期限','Custom order'));
      custom.value='custom';custom.disabled=true;$('scenario').append(custom);
    }
    $('scenario').value=edit?'custom':String(index);
    document.querySelector('.photo img').alt=tr('LT-12 提燈概念圖','LT-12 lantern concept');
    put('email',edit?'Please quote exactly '+number(q.qty)+' LT-12 Rev B lanterns for this release. No extra units.':c.email);
    put('deadline',tr('最晚第 '+q.days+' 天到倉','Due by day '+q.days));
    $('offers').replaceChildren(...CartonRules.suppliers.map(supplier));
    for(const id of choices)put(id,vendor(id));
    put('invalid','');
    for(const id of choices)$(id).disabled=!$('params').hidden;
    reveal();
  }
  function reset(i,scroll=false){
    index=i;edit=null;answer=null;fault=false;
    $('params').hidden=true;$('modify').setAttribute('aria-expanded','false');
    render();
    if(scroll){$('scenario').focus({preventScroll:true});window.scrollTo(0,0);}
  }
  $('lang').addEventListener('click',()=>{en=!en;render();});
  $('next').addEventListener('click',()=>reset((index+1)%CartonCases.length));
  $('again').addEventListener('click',()=>reset((index+1)%CartonCases.length,true));
  $('scenario').addEventListener('change',()=>{
    if($('scenario').value!=='custom')reset(Number($('scenario').value));
  });
  for(const id of choices)$(id).addEventListener('click',()=>{
    answer=id;fault=false;reveal();
    $('verdict').focus({preventScroll:true});
    $('verdict').scrollIntoView({block:'start'});
  });
  $('modify').addEventListener('click',()=>{
    const open=$('params').hidden;
    $('params').hidden=!open;$('modify').setAttribute('aria-expanded',String(open));
    if(open){
      $('qty').value=request().qty??'';$('days').value=request().days;
      answer=null;fault=false;
    }
    render();
    if(open)$('qty').focus();
  });
  $('apply').addEventListener('click',()=>{
    const qty=$('qty').value,days=$('days').value;
    if(!/^[1-9]\d{0,3}$/.test(qty)||Number(qty)>5000||!/^[1-9]\d?$/.test(days)||Number(days)>90){
      put('invalid',tr('請輸入 1–5,000 件及 1–90 天的整數。','Enter whole values of 1–5,000 units and 1–90 days.'));
      return;
    }
    edit={qty:Number(qty),days:Number(days)};answer=null;fault=false;
    $('params').hidden=true;$('modify').setAttribute('aria-expanded','false');render();
    $('A').focus({preventScroll:true});
  });
  $('restore').addEventListener('click',()=>reset(index));
  $('fault').addEventListener('click',()=>{fault=!fault;audit();});
  $('copy').addEventListener('click',async()=>{
    const note=$('draft').textContent;
    if(!note||$('note').hidden)return;
    let msg;
    try{await navigator.clipboard.writeText(note);msg=tr('已複製，尚未寄出。','Copied. Nothing sent.');}
    catch{msg=tr('請手動選取草稿複製。','Select the draft to copy it manually.');}
    if($('draft').textContent===note)put('copied',msg);
  });
  $('export').addEventListener('click',()=>{
    if(!answer||fault||$('note').hidden)return;
    const s=CartonRules.evaluate(request());
    const report={scope:'Internal fictional review. USD cents. No authorization.',caseId:edit?null:scenario().id,
      email:$('email').textContent,selected:answer,reference:s,source:edit?'rules':'recorded AI and rules',
      recorded:edit?null:scenario().ai,buyerDraft:CartonRules.buyerNote(request())};
    const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));
    const a=elem('a');a.href=url;a.download='LT-12-review-'+(report.caseId??'custom')+'.json';
    document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),3000);
  });
  render();
})();
