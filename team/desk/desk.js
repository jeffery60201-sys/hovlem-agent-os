// SPDX-License-Identifier: MIT
(function(){
  'use strict';
  const $=id=>document.getElementById(id);
  const el=(tag,text='')=>{const n=document.createElement(tag);n.textContent=text;return n;};
  const put=(id,value)=>{$(id).textContent=value;};
  const button=(text,run,css='')=>{
    const node=el('button',text);node.className=css;node.addEventListener('click',run);return node;
  };
  const usd=n=>n==null?'—':'US$'+(n/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
  const phaseLabels={DOCUMENTS:'單據異常',PRICE:'報價覆核',INSPECT:'輸入抽驗',REINSPECT:'待複驗',
    QUALITY:'驗貨覆核',RECEIVE:'待登錄實收',SHORT:'追蹤短收',CLOSED:'已結案',RETURNED:'已退回',
    DISAGREE:'判讀歧異',HOLD:'暫停交接'};
  const group=p=>p==='CLOSED'?'closed':['PRICE','INSPECT','QUALITY','RECEIVE'].includes(p)?'pending':'blocked';
  const sources={replay:'AI 建議重播',rules:'本機規則',error:'判讀異常'};
  const records=[];
  let active,filter='all',serial=205,busy=false,unlockAt=0;
  const rows=TradeProspects.sample();
  function tab(name){
    for(const key of ['orders','leads','rules']){
      $(key).hidden=key!==name;$(key+'Tab').setAttribute('aria-pressed',String(name===key));
    }
    put('message','');
  }
  for(const key of ['orders','leads','rules'])$(key+'Tab').addEventListener('click',()=>tab(key));
  function item(title,caption,info,selected,onClick,warn=false){
    const btn=button('',onClick,'item'+(warn?' warn':''));
    btn.setAttribute('aria-pressed',String(selected));
    const row=el('div');row.className='bar';row.append(el('b',title),el('span',caption));
    btn.append(row,el('p',info));return btn;
  }
  async function add(docs,account,example=false){
    const flow=await TradeDesk.open(docs,{recording:TeamTrial});
    const id=flow.snapshot().check.po;
    if(records.some(r=>r.id.toUpperCase()===id.toUpperCase()))throw Error('Duplicate PO');
    const entry={id,flow,account,example,prior:[]};
    records.push(entry);return entry;
  }
  function select(record,scroll=false){
    if(busy)return;
    active=record;render();
    if(scroll&&globalThis.matchMedia?.('(max-width:820px)').matches)$('detail').scrollIntoView({block:'start'});
  }
  function show(record){
    filter='all';$('find').value='';tab('orders');select(record,true);
  }
  function queue(){
    const buckets={all:records.length,pending:0,blocked:0,closed:0};
    const list=records.map(record=>{
      const s=record.flow.snapshot();buckets[group(s.phase)]++;return {record,s};
    });
    const q=$('find').value.trim().toLowerCase();
    const matches=list.filter(({record,s})=>(filter==='all'||filter===group(s.phase))&&
      [record.account,record.id,...s.check.documents.map(d=>d.sku)].join(' ').toLowerCase().includes(q));
    $('metrics').replaceChildren(...[['all','全部案件'],['pending','等你處理'],['blocked','需排除異常'],['closed','已結案']].map(([id,label])=>{
      const b=button(label,()=>{if(!busy){filter=id;$('find').value='';render();}},id==='blocked'?'warn':'');
      b.append(el('strong',buckets[id]));b.setAttribute('aria-pressed',String(id===filter));return b;
    }));
    if(!matches.some(pair=>pair.record===active))active=matches[0]?.record;
    $('queue').replaceChildren(...matches.map(({record,s})=>item(record.id,phaseLabels[s.phase],record.account+' · '+usd(s.check.amountCents),record===active,
      ()=>select(record,true),group(s.phase)==='blocked')));
    if(!matches.length)$('queue').append(el('p','沒有符合的案件。'));
    $('detail').hidden=!active;
  }
  function facts(rows){
    $('evidence').replaceChildren(...rows.map(({label,value})=>{
      const p=el('p');p.append(el('b',label),el('span',value));return p;
    }));
  }
  function field(id,title,max,min=0){
    const label=el('label',title),input=el('input');
    input.type='number';input.id=id;input.min=min;input.max=max;input.required=true;input.step='1';
    label.append(input);$('actions').append(label);
    return ()=>{if(!/^\d+$/.test(input.value))throw Error('Input required');return Number(input.value);};
  }
  function controls(s,step){
    const record=active;
    const act=(id,label,values=()=>({}),primary=true)=>{
      const b=button(label,async e=>{
        if(busy||e.detail>1||Date.now()<unlockAt||active!==record)return;
        busy=true;b.disabled=true;put('feedback','');
        try{
          if(id==='CORRECT'){
            const replacement=await TradeDesk.open(TradeDesk.sample(record.example),{recording:TeamTrial});
            record.prior.push(s);record.flow=replacement;
          }else await record.flow.act(id,s.revision,values());
          unlockAt=Date.now()+550;filter='all';render();
        }catch{
          put('feedback','請核對數字。抽驗總數最多 80 件，A 批需 1–700 件、B 批限 500 件，補收須等於全部未交量。');
        }finally{busy=false;b.disabled=false;}
      },primary?'primary':'');
      b.id='do-'+id;$('actions').append(b);
    };
    const hint=text=>put('todo',text);
    const hold=s.state?.steps.find(v=>v.status==='HOLD');
    $('actions').replaceChildren();put('feedback','');
    $('phase').parentElement.parentElement.className='action'+(group(s.phase)==='blocked'?' warn':'');
    put('phase',phaseLabels[s.phase]);put('source',sources[step?.source]||'文件與人工紀錄');
    facts(step?.details||[]);
    $('problems').replaceChildren(...s.check.issues.map(problem=>{
      const p=el('p',problem.message+' ');
      p.append(button(problem.ref,()=>lookup(problem.ref),'link'));return p;
    }));
    switch(s.phase){
      case 'DOCUMENTS':
        hint('請核對原始文件。問題排除前，五個角色不會繼續作業。');
        if(record.example)act('CORRECT','模擬收到更正文件，重新核對');
        break;
      case 'PRICE':
        hint(s.state.steps[1].summary+' 核對下列毛利後，再進入驗貨。');
        act('CONFIRM_PRICE','確認報價');act('RETURN','退回重查',undefined,false);break;
      case 'INSPECT':case 'REINSPECT':{
        hint((hold?.summary||'請登錄本次 80 件抽驗。')+' 最多 2 件重大不良、0 件致命不良。');
        const major=field('major','重大不良',80),critical=field('critical','致命不良',80);
        act('REPORT',s.phase==='INSPECT'?'提交抽驗':'提交新複驗',()=>({major:major(),critical:critical()}));break;
      }
      case 'QUALITY':
        hint('請核對檢驗報告編號和不良數。放行後仍須登錄倉庫實收量。');
        act('RELEASE','確認驗貨，模擬放行');act('RETURN','退回重查',undefined,false);break;
      case 'RECEIVE':{
        hint('請分別登錄實收。本例可試 A 批 688 件、B 批 500 件，第二張收貨單將重送一次。');
        const a=field('unitsA','A 批實收',700,1),b=field('unitsB','B 批實收',500,500);
        act('RECEIPT','核銷收貨單',()=>({a:a(),b:b()}));break;
      }
      case 'SHORT':{
        hint(step.summary+' 有補收憑證後，再一次登錄全部差額。');
        const quantity=field('balance','補收件數',step.handoff.open,1);
        act('MAKEUP','登錄補收',()=>({quantity:quantity()}));break;
      }
      case 'CLOSED':hint('1,200 件已收齊。可下載這次演練的內部紀錄。');break;
      case 'RETURNED':hint('已撤回這份草稿。重新檢查後仍需人工核准。');act('RETRY','重新檢查');break;
      case 'HOLD':
        hint(hold?.summary||'請交由人工確認。');
        if(record.example===204)act('CORRECT','模擬重新議價至 US$8.75，重核 PO 和 PI');
        break;
      default:hint(hold?.summary||'請交由人工確認。');
    }
  }
  function render(){
    queue();if(!active)return;
    const s=active.flow.snapshot();
    const steps=s.state?.steps||TeamRoles.names.map(name=>({name,status:'WAITING'}));
    const step=steps.find(x=>['REVIEW','HOLD'].includes(x.status))||(s.phase==='CLOSED'?steps[4]:null);
    put('account',active.account+'　 /　'+(active.prior.length+1)+' 版');
    put('order',active.id+' · '+(s.check.documents.find(d=>d.type==='PO')?.sku||'待核對'));
    put('total','PO 金額 '+usd(s.check.amountCents));
    $('roles').replaceChildren(...steps.map((st,i)=>{
      const n=el('div','0'+(i+1)+' '+st.name);
      n.className=st.status==='DONE'?'done':st===step?'now':'';
      return n;
    }));
    controls(s,step);
    $('documents').replaceChildren(...s.check.documents.map(d=>{
      const tr=el('tr');
      for(const v of [d.id,d.sku+' '+d.revision,d.quantity,d.unitCents?d.currency+' '+(d.unitCents/100).toFixed(2):'—',d.terms||d.batch+' 批'])tr.append(el('td',v));
      return tr;
    }));
    $('events').replaceChildren(...steps.filter(st=>st.summary).map(st=>{
      const n=el('div');n.append(el('b',st.name+' · '+sources[st.source]),el('p',st.summary));
      if(st.draft)n.append(el('p','英文草稿　'+st.draft));
      return n;
    }));
    if(!$('events').children.length)$('events').append(el('p','尚未交接。'));
  }
  $('find').addEventListener('input',render);
  $('all').addEventListener('click',()=>{filter='all';$('find').value='';render();});
  $('download').addEventListener('click',()=>{
    if(!active)return;
    const body={notice:'Internal exercise only. Contains synthetic costs.',account:active.account,
      prior:active.prior,current:active.flow.snapshot()};
    const url=URL.createObjectURL(new Blob([JSON.stringify(body,null,2)],{type:'application/json'}));
    const a=el('a');a.href=url;a.download=active.id+'-internal.json';document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),2000);
  });
  $('fill').addEventListener('click',()=>{$('raw').value=JSON.stringify(TradeDesk.sample(serial++),null,2);});
  $('import').addEventListener('click',async()=>{
    if(busy)return;
    try{
      busy=true;
      const entry=await add(JSON.parse($('raw').value),'本機貼入 · 模擬資料');
      busy=false;$('raw').value='';show(entry);
    }catch{put('message','未加入。請檢查文件欄位、單號和 JSON，勿重複匯入同一張 PO。');}
    finally{busy=false;}
  });
  let selected='';
  function buyers(){
    const leads=TradeProspects.rank(rows,$('query').value);
    const lead=leads.find(r=>r.domain===selected)||leads[0];
    selected=lead?.domain||'';
    const status={NEW:'可開發',BLOCKED:'拒絕聯繫',REVIEW:'需確認',CONTACTED:'已接洽'};
    put('counts',rows.length+' 筆原始名單 · 符合搜尋 '+leads.length+' 家 · 可開發 '+leads.filter(r=>r.status==='NEW').length+' 家');
    $('results').replaceChildren(...leads.map(r=>item(r.company,status[r.status],r.domain,r===lead,
      ()=>{selected=r.domain;buyers();},r.status!=='NEW')));
    put('company',lead?.company||'未找到相符公司');put('why',lead?.reasons.join(' · ')||'');
    put('leadState',lead?status[lead.status]+'　 /　'+lead.score+' 分':'');
    $('contact').replaceChildren();
    if(lead?.draft){
      $('contact').append(el('pre',lead.draft),button('標記已接洽',()=>{
        rows.filter(r=>TradeProspects.rank([r])[0]?.domain===lead.domain).forEach(r=>{r.contacted=true;});buyers();
      }));
    }
    if(lead&&['NEW','CONTACTED'].includes(lead.status)){
      const existing=records.find(r=>r.account===lead.company);
      $('contact').append(button(existing?'查看這張模擬訂單':'模擬收到 PO，交給五個角色',async event=>{
        if(busy)return;
        event.currentTarget.disabled=true;
        if(existing){event.currentTarget.disabled=false;return show(existing);}
        busy=true;
        try{
          const entry=await add(TradeDesk.sample(serial++),lead.company);
          busy=false;buyers();show(entry);
        }finally{busy=false;}
      },'primary'));
    }
  }
  $('query').addEventListener('input',buyers);
  function lookup(q){
    tab('rules');if($('question').value!==q)$('question').value=q;
    const refs=TradeDesk.lookup(q);
    $('answers').replaceChildren(...refs.map(r=>{
      const box=el('div');box.append(el('b',r.id),el('p',r.text));return box;
    }));
    if(!refs.length)$('answers').append(el('p','本案例沒有足夠依據，請核對料號、版次或查詢其他條文。'));
  }
  $('question').addEventListener('input',()=>lookup($('question').value));
  for(const q of ['SPEC-B','到倉交期','毛利','抽驗','裝箱','PO 單價'])$('suggestions').append(button(q,()=>lookup(q)));
  async function init(){
    const first=await add(TradeDesk.sample(),'Harbor Lane');
    const price=TradeDesk.sample(202);price[1].unitCents=874;
    await add(price,'Redwood Market',202);
    const packed=TradeDesk.sample(203);packed[2].quantity=688;
    await add(packed,'Elm & Pine',203);
    const low=TradeDesk.sample(204);low[0].unitCents=low[1].unitCents=833;
    await add(low,'Seaboard Supply',204);
    active=first;render();buyers();lookup('到倉交期');tab('orders');
  }
  init().catch(()=>put('message','載入失敗，請確認網站檔案完整並重新整理。'));
})();
