// SPDX-License-Identifier: MIT
'use strict';
(() => {
  const el = id=>document.getElementById(id);
  const nodes = q=>Array.from(document.querySelectorAll(q));
  const text = (id,v)=>{el(id).textContent=v;};
  const tag = (t,v='')=>{const n=document.createElement(t); n.textContent=v; return n;};
  const role = {admin:'管理員',member:'業務',reviewer:'覆核人員'};
  const status = {pending:'待覆核',approved:'已核准',rejected:'已退回',synced:'已送 ERP'};
  const actionNames = {'create-order':'提交訂單','sync-erp':'送入 ERP','switch-demo':'切換角色',approve:'核准',reject:'退回',login:'登入',register:'建立企業','add-user':'建立帳號','add-document':'新增文件',demo:'建立示範'};
  const usd = n=>'US$'+Number(n).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
  const values = form=>Object.fromEntries(new FormData(form));
  let state, busy=false, orderDirty=false;
  function tell(v='',error=false){
    text('message',v);el('message').hidden=!v;el('message').dataset.error=String(error);
  }
  async function api(name,data={},ext){
    const headers={'X-Hovlem':'workbench'};
    if(state)headers['X-Workspace-Actor']=state.user.id;
    if(ext) headers['X-File-Type']=ext;
    else headers['Content-Type']='application/json';
    const res=await fetch('/api/'+name,{method:'POST',headers,body:ext?data:JSON.stringify(data)});
    const out=await res.json();
    if(!res.ok){
      if(res.status===401 && state) location.reload();
      throw new Error(out.error||'請重試');
    }
    return out;
  }
  function task(fn){
    return async event=>{
      event?.preventDefault();
      if(busy)return;
      busy=true;tell('處理中…');document.body.classList.add('busy');
      const locked=nodes('input,button,select,textarea').filter(i=>!i.disabled);
      // Preserve FormData membership while blocking repeated submissions.
      locked.forEach(i=>i.inert=true);
      try{await fn(event);if(el('message').textContent==='處理中…')tell();}
      catch(e){tell(e.message||'無法完成操作',true);el('message').scrollIntoView({block:'nearest'});}
      finally{locked.forEach(i=>i.inert=false);document.body.classList.remove('busy');busy=false;}
    };
  }
  function on(id,event,fn){el(id).addEventListener(event,task(fn));}
  function button(label,fn,primary=false){
    const b=tag('button',label);b.type='button';if(primary)b.className='primary';b.addEventListener('click',task(fn));return b;
  }
  function table(headers,rows) {
    const box=tag('div');box.className='scroll';
    const tbl=tag('table');const head=tag('thead'),tr=tag('tr'),body=tag('tbody');
    for(const h of headers)tr.append(tag('th',h));
    head.append(tr);
    for(const r of rows){const line=tag('tr');for(const v of r)line.append(tag('td',v));body.append(line);}
    tbl.append(head,body);box.append(tbl);return box;
  }
  function tab(id) {
    nodes('.view').forEach(v=>v.hidden=v.id!==id);
    nodes('[data-tab]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tab===id)));
    tell();
  }
  nodes('[data-tab]').forEach(b=>b.addEventListener('click',()=>tab(b.dataset.tab)));
  nodes('[data-refresh]').forEach(b=>b.addEventListener('click',task(()=>refresh())));
  function drawOrders(){
    const box=el('orders');box.replaceChildren();
    const u=state.user;
    text('reviewTip',u.demo?(u.role==='member'?'送審後按頁首「切換至覆核人員」。':'核對明細後按「核准」，再按「送入模擬 ERP」。'):'由另一名管理員或覆核人員檢查明細。');
    if(!state.orders.length)box.append(tag('p','還沒有訂單，請先從「訂單辨識」送審。'));
    for(const r of state.orders){
      const card=tag('article');card.className='order';
      card.append(tag('h3',r.poNumber+'　·　'+status[r.status]),tag('p',usd(r.total)+'　／　'+r.createdBy+' 提交'+(r.reviewedBy?'　／　'+r.reviewedBy+' 覆核':'')),
        table(['料號','件數','單價','小計'],r.items.map(i=>[i.sku,i.qty,usd(i.price),usd(i.amount)])));
      if(r.note)card.append(tag('p','註記　'+r.note));
      if(r.erpId)card.append(tag('p','ERP　'+r.erpId));
      if(r.status==='pending'&&u.username!==r.createdBy&&u.role!=='member'){
        const note=tag('input');note.placeholder='覆核意見（選填）';note.maxLength=500;note.setAttribute('aria-label',r.poNumber+' 覆核意見');
        const actions=tag('div');actions.className='row';
        for(const [key,label] of [['approve','核准'],['reject','退回']]){
          actions.append(button(label,async()=>{
            await api('review',{id:r.id,decision:key,note:note.value});await refresh();
            tell(r.poNumber+' 已'+label+'。');
          },key==='approve'));
        }
        card.append(note,actions);
      }else if(r.status==='approved'){
        card.append(button('送入模擬 ERP',async()=>{
          await api('sync',{id:r.id});await refresh();tell('模擬 ERP 已建立銷售單，庫存已更新。');
        },true));
      }else if(r.status==='pending') card.append(tag('small','等待其他覆核人員確認。'));
      box.append(card);
    }
  }
  function showDocs(){
    const list=el('source').value==='example'?state.examples:state.documents;
    text('doclist',list.map(x=>x.title).join('　·　')||'請先將一份 SOP 加入企業文件庫。');
    el('answer').replaceChildren();
  }
  function draw(){
    const u=state.user;
    el('session').hidden=false;el('login').hidden=true;el('workspace').hidden=false;
    text('where',u.demo?'示範工作區 · 登出後清除':u.company);
    text('identity',u.username+' · '+role[u.role]);
    el('switch').hidden=!u.demo;
    text('switch',u.role==='member'?'切換至覆核人員':'切換至業務');
    el('model').disabled=!state.modelConfigured;
    text('modelInfo',state.modelConfigured?'只在勾選後傳給本機模型':'未設定模型，使用本機檢索及試算');
    el('addUser').hidden=u.role!=='admin';
    el('users').replaceChildren(table(['帳號','角色'],state.users.map(x=>[x.username,role[x.role]])));
    el('inventory').replaceChildren(table(['料號','件數'],state.inventory.map(x=>[x.sku,x.qty])));
    el('audit').replaceChildren(...state.audit.map(x=>{
      const a=tag('div');a.className='entry';
      a.append(tag('small',new Date(x.at).toLocaleString('zh-TW')),tag('p',[x.actor,actionNames[x.action]||x.action,x.detail].filter(Boolean).join('　·　')));return a;
    }));
    drawOrders();showDocs();
  }
  async function refresh(){
    const before=state?.user;
    const fresh=await api('state');
    if(before && before.company!==fresh.user.company) {location.reload();return;}
    state=fresh;draw();
    if(!before){tab('intake');resetQuote();blankOrder();}
  }
  on('signin','submit',async e=>{
    await api(e.submitter?.value||'login',values(el('signin')));el('signin').reset();await refresh();
  });
  on('demo','click',async()=>{await api('demo');await refresh();await sample('txt');});
  on('logout','click',async()=>{await api('logout');location.reload();});
  on('switch','click',async()=>{
    const switched=await api('role',{role:state.user.role==='member'?'reviewer':'member'});
    state.user=switched.user;
    await refresh();tab('approval');
  });
  on('addUser','submit',async()=>{
    await api('users',values(el('addUser')));el('addUser').reset();await refresh();tell('帳號已建立。請使用獨立瀏覽器工作階段登入。');
  });
  function lines(){
    return nodes('#items .line').map(n=>Object.fromEntries(Array.from(n.querySelectorAll('input')).map(i=>[i.name,i.value.trim()])));
  }
  function recalc(){
    el('confirmed').checked=false;
    const cents=lines().reduce((s,i)=>s+Number(i.qty)*Math.round(Number(i.price)*100),0);
    const diff=cents-Math.round(Number(el('declared').value)*100);
    text('sum',Number.isSafeInteger(cents)?usd(cents/100):'請確認數字');
    text('delta',el('declared').value&&diff?'與原單總額相差 '+usd(Math.abs(diff)/100)+'，請核對明細。':'');
  }
  function line(item={}){
    const n=tag('div');n.className='line';
    for(const [key,label] of [['sku','料號'],['qty','件數'],['price','單價']]){
      const input=tag('input');input.name=key;input.setAttribute('aria-label',label);input.required=true;
      if(key!=='sku'){input.type='number';input.min=input.step=key==='qty'?'1':'0.01';input.max='1000000';} else input.maxLength=40;
      input.value=item[key]??'';n.append(input);
    }
    const del=button('×',()=>{n.remove();orderDirty=true;recalc();});del.setAttribute('aria-label','刪除此行');
    n.append(del);el('items').append(n);
  }
  function blankOrder(){
    orderDirty=false;
    el('submitOrder').reset();el('purchaseFile').value='';el('items').replaceChildren();line();recalc();
    text('raw','請載入一份文件，或直接在明細中輸入。');text('method','');text('warnings','');
  }
  function applyPO(x,filename=''){
    if(orderDirty&&!window.confirm('目前有尚未送審的訂單內容，要用新文件取代嗎？'))return;
    orderDirty=Boolean(filename);
    el('items').replaceChildren();el('po').value=x.poNumber||'';el('declared').value=x.total??'';
    if(x.items.length)x.items.forEach(line);else line();
    text('raw',x.text);text('method',(filename?filename+'　·　':'')+'辨識方式　'+x.method);text('warnings',x.warnings.join(' '));recalc();
    tell('請核對原始文件，送審前可直接修改明細。');
  }
  async function parse(file,ext){
    if(!file || file.size>5*1024*1024)throw new Error('請選擇 5 MiB 以內的檔案。');
    return api('extract',file,ext);
  }
  async function sample(ext){
    const res=await fetch('/sample-po.'+ext);
    if(!res.ok)throw new Error('找不到範例文件');
    applyPO(await parse(await res.blob(),ext));
  }
  on('example','click',()=>sample('txt'));
  on('samplePdf','click',()=>sample('pdf'));
  on('purchaseFile','change',async()=>{
    const f=el('purchaseFile').files[0];if(!f)return;
    el('purchaseFile').value='';
    applyPO(await parse(f,f.name.split('.').pop().toLowerCase()),f.name);
  });
  el('submitOrder').addEventListener('input',e=>{orderDirty=true;if(e.target!==el('confirmed'))recalc();});
  on('add','click',()=>{line();orderDirty=true;recalc();});
  on('submitOrder','submit',async()=>{
    if(!el('confirmed').checked) throw new Error('請先核對原單');
    const payload={poNumber:el('po').value,items:lines(),currency:'USD',declaredTotal:el('declared').value};
    await api('orders',payload);blankOrder();await refresh();tab('approval');tell('已送審。請由另一人覆核。');
  });
  on('sopFile','change',async()=>{
    const f=el('sopFile').files[0];if(!f)return;
    el('sopFile').value='';
    const doc=await parse(f,f.name.split('.').pop().toLowerCase());
    if((el('docText').value||el('docTitle').value)&&!window.confirm('要用新文件取代尚未儲存的 SOP 名稱及內文嗎？'))return;
    el('docText').value=doc.text;el('docTitle').value=f.name.slice(0,120);
    tell('已讀取文件。請核對文字後再儲存。');
  });
  on('docForm','submit',async()=>{
    await api('documents',{title:el('docTitle').value,text:el('docText').value});
    el('docForm').reset();el('source').value='own';el('question').value='';await refresh();tell('企業文件已加入。');
  });
  el('source').addEventListener('change',showDocs);
  el('question').addEventListener('input',()=>el('answer').replaceChildren());
  on('ask','submit',async()=>{
    const box=el('answer');box.replaceChildren();
    const r=await api('answer',{question:el('question').value,source:el('source').value,useOllama:el('model').checked});
    box.append(tag('h3',({ollama:'本機模型選段',extractive:'文件摘錄',abstain:'尚無依據'})[r.mode]));
    if(!r.citations.length)box.append(tag('p',r.answer));
    for(const [i,c] of r.citations.entries())box.append(tag('small','['+(i+1)+'] '+c.title+' · '+c.section),tag('blockquote',c.excerpt));
    for(const w of r.warnings)box.append(tag('p',w));
  });
  function historyMode(){
    const own=el('historySource').value==='own';
    el('historyTable').hidden=own;el('pasteHistory').hidden=!own;
    el('quoteResult').replaceChildren();
  }
  function resetQuote(){
    for(const [name,v] of Object.entries(state.sampleRequest))el('quoteForm').elements.namedItem(name).value=v;
    el('historySource').value='example';el('history').value=JSON.stringify(state.history,null,2);
    el('historyTable').replaceChildren(table(['報價單','料號 / 版次','件數','單價'],state.history.map(r=>[r.id,r.sku+' / '+r.revision,r.qty,usd(r.price)])));
    historyMode();
  }
  on('resetQuote','click',resetQuote);
  el('historySource').addEventListener('change',historyMode);
  for(const id of ['history','quoteForm'])el(id).addEventListener('input',()=>el('quoteResult').replaceChildren());
  on('quoteForm','submit',async()=>{
    const request=values(el('quoteForm'));
    for(const key of ['hole','qty','tolerance'])request[key]=Number(request[key]);
    const data={request,source:el('historySource').value,useOllama:el('model').checked};
    if(data.source==='own'){
      try{data.history=JSON.parse(el('history').value);}catch{throw new Error('請確認歷史報價 JSON 格式。');}
    }
    const box=el('quoteResult');box.replaceChildren();
    const r=await api('suggest',data);
    box.append(tag('h3',r.status==='review'?'待覆核　'+usd(r.total):'暫停估價'),tag('p',r.answer),
      tag('small',r.mode==='ollama'?'金額由規則計算，本機模型排列追問順序。':'使用本機規則試算。'));
    if(r.matches?.length)box.append(table(['單號','參考單價','差異'],r.matches.map(x=>[x.id,usd(x.price),x.differences.join('、')||'無'])));
    for(const w of r.warnings)box.append(tag('p',w));
  });
  if(location.protocol==='file:') tell('請從專案根目錄執行 Start-HOVLEM.cmd 或 node workbench/server.js，再開啟顯示的網址。',true);
  else refresh().catch(e=>{if(!e.message.includes('登入'))tell(e.message,true);});
})();
