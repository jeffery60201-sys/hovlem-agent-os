// SPDX-License-Identifier: MIT
(function(){
  'use strict';
  const V=Visit;
  const $=id=>document.getElementById(id);
  const make=(tag,text='',cls='')=>{
    const node=document.createElement(tag);
    node.textContent=text;
    if (cls) node.className=cls;
    return node;
  };
  const samples={"zh":"抽查 20 盞提燈，2 盞 LED 閃爍。｜負責：品管組｜期限：2026-12-31｜重大\n外箱條碼無法掃描，需重貼標籤。｜負責：包裝組｜期限：2027-01-04｜一般\n裝配工位缺少首件檢驗紀錄。｜負責：生產組｜一般\n底座缺料，出貨可能延誤三天。｜負責：物料組｜期限：2027-01-03｜重大","en":"Two of 20 lanterns had flickering LEDs. | Owner: Quality | Due: 2026-12-31 | High\nThe barcode on the outer carton cannot be scanned. | Owner: Packing | Due: 2027-01-04 | Normal\nThe line is missing a first article inspection record. | Owner: Production | Normal\nA component shortage could delay shipment by three days. | Owner: Planning | Due: 2027-01-03 | High"};
  const filters=['all','pending','open','overdue','closed'];
  let en=new URLSearchParams(location.search).get('lang')==='en';
  let board=null, original='', selected=null, filter='all', demo=false, changed=false;
  const T=(zh,english)=>en?english:zh;
  const words={
    quality:['品質','Quality'],packaging:['包裝','Packaging'],process:['製程','Process'],
    delivery:['交期','Delivery'],review:['待判斷','Uncertain'],pending:['待覆核','Pending'],
    all:['全部','All'],open:['列管中','Open'],closed:['已結案','Closed'],excluded:['不列管','Excluded'],
    high:['重大','High'],normal:['一般','Normal'],overdue:['已逾期','Overdue'],
    owner:['責任人','Owner'],due:['改善期限','Due date'],priority:['優先度','Priority'],
    category:['分類','Category'],action:['英文改善要求','Request in English'],evidence:['佐證或原因','Evidence or reason']
  };
  const word=key=>T(...words[key]);
  const labels=Array.from(document.querySelectorAll('[data-en]')).map(el=>[el,el.textContent]);
  function translate(){
    labels.forEach(([el,zh])=>{el.textContent=T(zh,el.dataset.en);});
    document.documentElement.lang=T('zh-Hant-TW','en');
    document.title=T('工廠訪廠 AI 助理','Factory visit assistant')+' · HOVLEM';
    $('lang').textContent=T('English','繁體中文');
    $('lang').lang=T('en','zh-Hant-TW');
    $('metrics').setAttribute('aria-label',T('依進度篩選','Filter by progress'));
    $('notes').placeholder=T('例：內盒標籤印錯｜負責：包裝組｜期限：2027-01-05｜一般',
      'Example: Wrong label | Owner: Packing | Due: 2027-01-05 | Normal');
  }
  const notice=msg=>{$('status').textContent=msg;};
  const inputError=msg=>{$('inputMsg').textContent=msg;};
  const current=()=>({site:$('site').value,date:$('date').value,asOf:$('asOf').value,notes:$('notes').value});
  function fill(data){for (const [id,value] of Object.entries(data)) $(id).value=value;}
  const dirty=()=>!board||original!==JSON.stringify(current());
  const localDate=()=>{
    const d=new Date();
    return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10);
  };
  function accept(next,example=false){
    board=next;demo=example;filter='all';selected=null;
    original=JSON.stringify(current());changed=false;
    notice('');inputError('');render();
  }
  function loadDemo(){
    const data={site:'LT-12 / F-07',date:'2026-12-29',asOf:'2027-01-02',notes:T(samples.zh,samples.en)};
    fill(data);accept(V.create(data),true);
  }
  function allowReplace(){
    return (!changed && (!dirty() || (!board && !$('notes').value.trim()))) ||
      window.confirm(T('這會取代現有內容和覆核進度。確定繼續？','Replace the current notes and review progress?'));
  }
  function focusResults(){
    if (window.innerWidth<=840) $('metrics').scrollIntoView({block:'start'});
  }
  function errorText(e){
    switch(e.message){
      case 'DATES':return T('追蹤基準日不得早於訪廠日或任何結案日。','Use dates on or after the visit and all recorded closures.');
      case 'COUNT':return T('請輸入 1 至 50 行紀錄。','Enter 1–50 observations.');
      case 'OBSERVATION':return T('每一行都要有實際觀察內容。','Include an observation on each line.');
      default:return T('請檢查代號和紀錄。每行上限 600 字，勿填控制字元。','Check the site code and notes. Use up to 600 characters per line without control characters.');
    }
  }
  function analyze(){
    try{
      if(!dirty()){
        selected=board.items[0].id;filter='all';render();focusResults();return;
      }
      const data=current(),next=V.create(data);
      if(changed&&board&&!window.confirm(T('重新整理會重設目前的覆核和佐證。確定繼續？','Reset the current reviews and evidence?')))return;
      accept(next);changed=true;focusResults();
    }catch(e){inputError(errorText(e));}
  }
  function get(id){return board.items.find(i=>i.id===id);}
  function update(id,next,msg=''){
    board=next;changed=true;
    selected=id;notice(msg);render();
  }
  function meter(){
    const locked=dirty();
    for(const id of ['report','save'])$(id).disabled=locked;
    $('demoTag').hidden=!demo||locked;
    $('revert').hidden=!board||!locked;
    $('metrics').replaceChildren();
    $('metrics').hidden=locked;
    if(locked){
      $('hint').textContent=T('請整理筆記以建立新的追蹤清單。','Analyze your notes to create a new tracker.');
      return;
    }
    const counts=V.summary(board);
    counts.all=board.items.length;
    for(const key of filters){
      const btn=make('button');
      btn.dataset.filter=key;
      btn.append(make('b',String(counts[key])),make('span',word(key)));
      btn.setAttribute('aria-pressed',String(key===filter));
      btn.onclick=()=>{filter=key;selected=null;render();};
      $('metrics').append(btn);
    }
    const missing=board.items.filter(i=>i.state==='pending' && V.missing(i,board).length).length;
    const tip=counts.pending
      ? T('點開逐筆確認，還有 '+missing+' 筆待補欄位。','Open each finding to review. Incomplete records — '+missing+'.')
      : counts.open?T('覆核完成，可在報告內複製英文草稿。','Review complete. Your email draft is in the report.')
        :T('所有事項已處理。','No outstanding actions.');
    $('hint').textContent=T('重大未結 '+counts.high+' 件','High priority unfinished · '+counts.high)+
      (counts.excluded?'　'+word('excluded')+' '+counts.excluded:'')+'　/　'+tip;
  }
  function heading(btn,i){
    const tags=make('span','','tags');
    tags.append(make('span',i.id,'ref'),make('span',word(i.category),'badge'));
    if(i.priority)tags.append(make('span',word(i.priority),'badge '+i.priority));
    tags.append(make('span',word(i.state),'tagState '+i.state),make('span',selected===i.id?'−':'+','arrow'));
    const caption=make('span','','caption');
    caption.append(make('span',i.owner||T('待指定責任人','No owner'),i.owner?'':'late'));
    const overdue=V.late(i,board),invalid=!i.due||i.due<board.date;
    caption.append(make('span',invalid?T('待補有效期限','Check due date'):
      (overdue?word('overdue')+' · ':T('期限 ','Due '))+i.due,(overdue||invalid)?'late':''));
    if(i.state==='pending' && V.missing(i,board).length)
      caption.append(make('b',T('需補資料','Incomplete'),'late'));
    btn.replaceChildren(tags,make('span',i.body,'observation'),caption);
    btn.setAttribute('aria-expanded',String(selected===i.id));
  }
  function button(text,cls,run){
    const b=make('button',text,cls);
    b.onclick=run;
    return b;
  }
  function field(key,value,options){
    const label=make('label',word(key));
    const el=make(options?'select':key==='action'?'textarea':'input');
    el.id='edit-'+key;
    if(options)for(const k of options)el.add(new Option(k?word(k):T('請選擇','Choose'),k));
    if(key==='due'){el.type='date';el.min=board.date;el.max='2199-12-31';}
    if(key==='action'){el.maxLength=280;el.rows=2;el.lang='en';}
    if(key==='owner')el.maxLength=60;
    el.value=value;
    label.append(el);return label;
  }
  function editor(item,btn){
    const id=item.id,box=make('div','','editor'),s=item.suggestion;
    const description=T('模型建議','Model suggestion')+' · '+word(s.category)+
      (s.terms.length?'　/　'+s.terms.join(' · '):'');
    const why=make('details');
    why.append(make('summary',T('原始筆記與判讀方式','Source and method')),
      make('p',item.source,'source'),make('p',T('用 208 筆虛構中英文短句做 TF-IDF 相似度比對。相近或不確定時交給人工判斷。責任人、期限與優先度由標籤擷取。','Local TF-IDF matching uses 208 synthetic examples. Weak or mixed signals need review. Owner, date and priority come from explicit tags.'),'subtle'));
    box.append(make('p',description,'subtle'),why);
    if(['closed','excluded'].includes(item.state)){
      box.append(make('p',word('evidence')+' · '+item.evidence+(item.closedOn?' / '+item.closedOn:''),'proof'),
        button(T('重新覆核','Reopen for review'),'link',()=>update(id,V.reopen(board,id))));
      return box;
    }
    const fields=make('div','','four');
    fields.append(field('category',item.category,V.categories),field('priority',item.priority,['','high','normal']),
      field('owner',item.owner),field('due',item.due));
    const action=field('action',item.action);
    const hint=make('p',T('英文會放入對外草稿，請補上實際改善要求。','This text goes into the email. Make the request specific.'),'subtle');
    const alert=make('p','','error');
    alert.setAttribute('role','alert');
    const buttons=make('div','','buttons');
    const approve=button(T('確認列管','Confirm action'),'primary',()=>{
      const row=get(id);
      if(proof.value.trim()){
        alert.textContent=T('已填寫不列管原因。若要列管，請先清空此欄。','Clear the exclusion reason to confirm this action.');
        return;
      }
      const missing=V.missing(row,board);
      if(missing.length){
        alert.textContent=T('請補齊或更正 ','Please check ')+missing.map(word).join(' · ');
        $('edit-'+missing[0]).focus();
        return;
      }
      let next;
      try{next=V.confirmItem(board,id);}catch{alert.textContent=T('請確認輸入欄位。','Check these fields.');return;}
      const target=next.items.find(r=>r.state==='pending'&&(!['overdue'].includes(filter)||V.late(r,next)));
      if(filter!=='overdue'&&filter!=='pending')filter='all';
      if(!target)filter='all';
      update(target?.id||null,next,id+' · '+word('open'));
      if(target)document.getElementById('item-'+target.id)?.scrollIntoView({block:'nearest'});
    });
    const proof=make('input');
    proof.id='proof';proof.maxLength=240;
    if(item.evidence)box.append(make('p',T('歷次紀錄 · ','Prior entry · ')+item.evidence,'subtle proof'));
    const closeLabel=make('label',T('實際結案日','Actual closure date'));
    const closedOn=make('input');
    closedOn.id='closedOn';closedOn.type='date';closedOn.min=board.date;closedOn.max=board.asOf;
    closedOn.value=item.priorClosure&&item.priorClosure<=board.asOf?item.priorClosure:board.asOf;
    closeLabel.append(closedOn);
    const proofLabel=make('label');
    const proofBtn=button('','outline',()=>{
      const current=get(id);
      if(!proof.value.trim()){alert.textContent=T('請先填寫佐證或原因。','Add evidence or a reason first.');proof.focus();return;}
      try{
        const next=current.state==='open'?V.close(board,id,proof.value,closedOn.value):V.exclude(board,id,proof.value);
        filter='all';update(null,next,id+' · '+word(next.items.find(i=>i.id===id).state));
      }catch(e){alert.textContent=e.message==='CLOSED_DATE'?T('結案日須在訪廠日與追蹤基準日之間。','Closure must fall between visit and review dates.'):T('請檢查佐證或原因。','Check the evidence or reason.');}
    });
    function controls(){
      const isOpen=get(id).state==='open';
      approve.hidden=isOpen;closeLabel.hidden=!isOpen;
      proofLabel.textContent=isOpen?T('已驗證的改善佐證，例如複驗單號','Verified evidence, e.g. retest report ID'):
        T('若不列管，請填寫原因','Reason if excluding this note');
      proofLabel.htmlFor='proof';
      proofBtn.textContent=isOpen?T('確認佐證並結案','Verify & close'):T('不列管','Exclude');
      proofLabel.className='proof';
      proofBtn.className=isOpen?'primary':'outline';
    }
    function revise(e){
      const input=e.target,key=input.id.slice(5);
      const last=get(id);
      try{
        if(!input.validity.valid && key==='due' && input.value!=='') {
          board=V.edit(board,id,{due:''});
        }else board=V.edit(board,id,{[key]:input.value});
        if(key==='category')$('edit-action').value=get(id).action;
        alert.textContent='';
      }catch{
        input.value=last[key];alert.textContent=T('無效的內容，已還原此欄。','Invalid entry. Previous value restored.');
      }
      if(last.state==='open')proof.value='';
      changed=true;heading(btn,get(id));controls();meter();
    }
    fields.addEventListener('input',revise);action.addEventListener('input',revise);
    buttons.append(approve,proofBtn);
    controls();
    box.append(fields,action,hint,closeLabel,proofLabel,proof,buttons,alert);
    return box;
  }
  function render(){
    meter();$('items').replaceChildren();
    if(dirty())return;
    for(const item of board.items){
      if(filter!=='all' && !(filter==='overdue'?V.late(item,board):item.state===filter)) continue;
      const active=selected===item.id;
      const card=make('article','','card finding'+(active?' active':''));
      card.id='item-'+item.id;
      const btn=make('button','','toggle');
      heading(btn,item);
      btn.onclick=()=>{
        selected=active?null:item.id;
        render();
        const next=$(card.id);
        next?.firstElementChild.focus({preventScroll:true});
        if(selected)next?.scrollIntoView({block:'nearest'});
      };
      card.append(btn);
      if(active)card.append(editor(item,btn));
      $('items').append(card);
    }
    if(!$('items').childElementCount)$('items').append(make('p',T('此條件下沒有紀錄。','No matching records.'),'subtle'));
  }

  function reportText(){
    const counts=V.summary(board);
    const lines=[T('內部訪廠報告','Internal visit report')+' · '+board.site,
      T('訪廠日 ','Visit ')+board.date+'　/　'+T('追蹤至 ','As of ')+board.asOf,
      ['pending','open','closed','excluded','overdue'].map(k=>word(k)+' '+counts[k]).join(' · ')];
    for(const i of board.items){
      lines.push('',i.id+' · '+word(i.state)+' · '+word(i.category)+(V.late(i,board)?' · '+word('overdue'):''),
        i.source,[i.owner,i.due,i.priority?word(i.priority):''].map(s=>s||'—').join(' / '));
      if(i.action && i.state!=='excluded')lines.push(i.action);
      if(i.evidence)lines.push(word('evidence')+' · '+i.evidence+(i.closedOn?' / '+i.closedOn:''));
      if(i.state==='pending'&&V.missing(i,board).length)lines.push(T('待補 ','Check ')+V.missing(i,board).map(word).join(', '));
    }
    return lines.join('\n');
  }
  function download(text,type,extension){
    const url=URL.createObjectURL(new Blob([text],{type:type+';charset=utf-8'}));
    const link=make('a');
    link.href=url;link.download='visit-'+board.date+'.'+extension;
    document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),5000);
  }
  $('report').onclick=()=>{
    if(dirty())return;
    $('summary').textContent=reportText();
    const email=V.email(board);
    $('draft').textContent=email || (V.summary(board).pending?
      T('請先逐筆確認列管或註明不列管原因。','Review every finding before drafting an email.'):
      T('沒有需要工廠回覆的列管項目。','No outstanding actions require a reply.'));
    $('draft').lang=email?'en':document.documentElement.lang;
    $('copy').disabled=!email;
    $('copyMsg').textContent='';
    $('out').showModal();$('out').scrollTop=0;
  };
  $('copy').onclick=async()=>{
    const text=V.email(board);
    if(!text||dirty())return;
    try{
      await navigator.clipboard.writeText(text);
      $('copyMsg').textContent=T('草稿已複製，尚未寄出。','Draft copied. Nothing sent.');
    }catch{$('copyMsg').textContent=T('請選取草稿，手動複製。','Select the draft and copy it manually.');}
  };
  $('exit').onclick=()=>$('out').close();
  $('download').onclick=()=>{if(!dirty())download('\uFEFF'+reportText(),'text/plain','txt');};
  $('save').onclick=()=>{
    if(dirty())return;
    download(JSON.stringify(board,null,2),'application/json','json');
    changed=false;
    notice(T('已要求下載內部檔案。請妥善保存。','Internal file download requested. Keep it private.'));
  };
  $('load').onclick=()=>$('file').click();
  $('file').onchange=async()=>{
    const file=$('file').files[0];
    $('file').value='';
    if(!file)return;
    try{
      if(file.size>1000000)throw new Error('SIZE');
      const next=V.restore(await file.text());
      if(!allowReplace())return;
      const {site,date,asOf}=next;
      fill({site,date,asOf,notes:next.items.map(i=>i.source).join('\n')});
      accept(next);changed=true;
      notice(T('已載入。保留先前欄位和佐證，請重新覆核。','File loaded. Review all fields and prior evidence again.'));
    }catch{inputError(T('無法讀取。請選用此工具匯出的有效 JSON，限 1 MB 內。','Choose a valid exported JSON file under 1 MB.'));}
  };
  $('csv').onclick=()=>{if(!dirty())download(V.csv(board,en),'text/csv','csv');};
  $('revert').onclick=()=>{
    if(board){fill(JSON.parse(original));inputError('');notice('');render();}
  };
  $('run').onclick=analyze;
  $('sample').onclick=()=>{if(allowReplace())loadDemo();};
  $('new').onclick=()=>{
    if(!allowReplace())return;
    const date=localDate();
    fill({site:'',date,asOf:date,notes:''});
    accept(null);$('site').focus();
  };
  $('lang').onclick=()=>{
    en=!en;translate();
    if(demo&&!changed&&!dirty())loadDemo();
    else{inputError('');notice('');render();}
  };
  for (const id of ['notes','site','date','asOf']){
    $(id).addEventListener('input',()=>{
      inputError('');notice('');
      if(id==='asOf' && board && JSON.stringify({...current(),asOf:board.asOf})===original){
        try{
          board=V.at(board,$('asOf').value);
          original=JSON.stringify(current());changed=true;filter='all';
        }catch(e){inputError(errorText(e));}
      }
      if(dirty()&&board&&!$('inputMsg').textContent)
        inputError(T('來源已變更。請重新整理，或還原原文保留進度。','Source changed. Reanalyze or revert the source to keep your progress.'));
      render();
    });
  }
  window.addEventListener('beforeunload',e=>{
    if(changed || (dirty()&&($('notes').value.trim()||board))){
      e.preventDefault();e.returnValue=true;
    }
  });
  function addNotes(text){
    const incoming=text.trim();
    if(!incoming)throw new Error('EMPTY');
    if(!dirty()){
      const result=V.append(board,incoming);
      const id=result.items[board.items.length].id;
      board=result;filter='all';selected=id;
      $('notes').value=board.items.map(i=>i.source).join('\n');
      original=JSON.stringify(current());changed=true;inputError('');render();
      notice(T('已新增紀錄，請覆核。','New notes added for review.'));
      setTimeout(()=>$('item-'+id)?.scrollIntoView({block:'nearest'}),0);
    }else{
      const notes=[$('notes').value.trim(),incoming].filter(Boolean).join('\n');
      V.create({site:'temp',date:'2027-01-01',asOf:'2027-01-01',notes});
      $('notes').value=notes;
      $('notes').dispatchEvent(new Event('input'));
      setTimeout(()=>$('notes').focus(),0);
    }
  }
  translate();loadDemo();
  const api={T,word,make,addNotes,board:()=>dirty()?null:board,demo:()=>demo,
    english:()=>en,localDate};
  VisitTools.mount(api);
  VisitPilot.mount(api);
})();
