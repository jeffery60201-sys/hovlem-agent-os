// SPDX-License-Identifier: MIT
(() => {
  'use strict';
  const lab=globalThis.LanternLab;
  const local=location.hostname==='127.0.0.1' && location.pathname==='/eval/local';
  const $=id=>document.getElementById(id);
  function el(tag, content='', css='') {
    const node=document.createElement(tag);
    node.textContent=content;
    if(css) node.className=css;
    return node;
  }
  function button(title, handler, css='quiet') {
    const node=el('button',title,css);
    node.type='button';
    node.onclick=handler;
    return node;
  }
  let data=lab.fixtures(), report=null, busy=false;
  const msg=(text,bad=false)=>{
    $('message').textContent=text;
    $('message').className=bad?'error':'';
  };
  async function post(path,body={}) {
    const r=await fetch('/api/'+path,{method:'POST',headers:{'Content-Type':'application/json','X-Hovlem':'evaluation'},body:JSON.stringify(body)});
    const result=await r.json();
    if(!r.ok) throw new Error(result.error || 'API 錯誤');
    return result;
  }
  function lock(yes) {
    busy=yes;
    document.querySelectorAll('input,textarea,button,select').forEach(e=>{e.disabled=yes;});
    $('download').disabled=yes || !report;
  }
  function dirty() {
    if (!report) return;
    report=null;
    render();
    msg('題組已修改，請重新執行評測。');
  }
  function editor(record,key,name,max,lines=0) {
    const label=el('label',name);
    const node=el(lines?'textarea':'input');
    if(lines) node.rows=lines;
    node.value=record[key];
    node.maxLength=max;
    node.oninput=()=>{record[key]=node.value;dirty();};
    label.append(node);
    return label;
  }
  function remove(list,i) {
    if(list.length===1) return msg('至少保留一份文件與一道問題。',true);
    if(list===data.documents && data.cases.some(t=>t.doc===list[i].id)) return msg('有題目仍引用此文件，請先變更題目。',true);
    list.splice(i,1);
    dirty(); renderEditor();
  }
  function renderEditor() {
    $('documents').replaceChildren();
    $('cases').replaceChildren();
    data.documents.forEach((d,i)=>{
      const box=el('div','','edit');
      box.append(el('b',d.id),button('移除',()=>remove(data.documents,i),'remove'),
        editor(d,'title','標題與版本',100),editor(d,'text','文件原文',4000,4));
      $('documents').append(box);
    });
    data.cases.forEach((t,i)=>{
      const box=el('div','','edit');
      const label=el('label','預期第一則引文');
      const select=el('select');
      select.add(new Option('應拒答',''));
      for(const d of data.documents) select.add(new Option(d.id,d.id));
      select.value=t.doc;
      label.append(select);
      const needle=editor(t,'needle','預期原文片段',240);
      needle.hidden=!t.doc;
      select.onchange=()=>{
        t.doc=select.value;
        needle.hidden=!t.doc;
        if(!t.doc) t.needle=needle.lastChild.value='';
        dirty();
      };
      box.append(el('b','Q'+(i+1)),button('移除',()=>remove(data.cases,i),'remove'),
        editor(t,'q','問題',500,2),label,needle);
      $('cases').append(box);
    });
  }
  const format=n=>n===0?'0':n<0.01?'<0.01':n.toFixed(2);
  function displayRow(row,i) {
    const parent=el('article');
    const test=report.dataset.cases[i];
    const head=el('div','','heading');
    head.append(el('b','Q'+(i+1)+'　'+lab.labels[row.status],row.status==='pass'?'pass':'issue'),
      el('small',row.mode+' · '+format(row.ms)+' ms'));
    parent.append(head,el('h3',test.q),el('p',test.doc?'預期　'+test.doc+'　'+test.needle:'預期　拒答'));
    if (!row.citations.length) parent.append(el('blockquote',row.answer));
    for (const c of row.citations) {
      const quote=el('blockquote');
      quote.append(el('small',c.id+' / '+c.section+' · '+c.title),el('div',c.excerpt));
      parent.append(quote);
    }
    for(const warning of row.warnings) parent.append(el('p',warning,'error'));
    const history=report.reviews.filter(r=>r.index===i);
    const panel=el('details','','review');
    const last=history.at(-1);
    panel.append(el('summary',last?(last.decision==='accept'?'人工接受':'人工退回')+' · 檢視紀錄':'人工覆核'));
    for(const h of history) panel.append(el('p',(h.decision==='accept'?'接受':'退回')+' · '+new Date(h.at).toLocaleString()+'　'+h.note));
    const label=el('label','覆核理由（必填）');
    const note=el('textarea');
    note.rows=2;
    note.maxLength=300;
    label.append(note);
    const error=el('div','','error');
    error.setAttribute('role','alert');
    async function save(decision) {
      if(busy) return;
      lock(true);
      try {
        const input={index:i,decision,note:note.value};
        const checked=lab.review(report,input);
        report=local?await post('review',{...input,id:report.id}):checked;
        parent.replaceWith(displayRow(row,i)); metrics();
        msg('已加入覆核紀錄，原始結果不變。');
      } catch(e) { error.textContent=e.message; }
      finally { lock(false); }
    }
    panel.append(label,button('接受答案',()=>save('accept'),'primary'),button('退回查證',()=>save('reject')),error);
    parent.append(panel);
    return parent;
  }
  function metrics() {
    $('metrics').replaceChildren();
    if(!report) return;
    const total=report.rows.length, pass=report.counts.pass || 0;
    const reviewed=new Set(report.reviews.map(r=>r.index)).size;
    for (const [label,value] of [
      ['摘錄與拒答正確率',Math.round(1000*pass/total)/10+'%'],
      ['符合基準',pass+' / '+total],['評測時間',format(report.elapsedMs)+' ms'],
      ['模型 API 費用','US$0'],['已覆核',reviewed+' / '+total]
    ]) {
      const cell=el('div');
      cell.append(el('small',label),el('strong',value));
      $('metrics').append(cell);
    }
  }
  function render() {
    metrics();
    $('download').disabled=!report || busy;
    $('rows').replaceChildren();
    if(!report) return $('rows').append(el('p','執行後會列出每題的引文、錯誤類別及覆核選項。'));
    report.rows.forEach((r,i)=>{
      if(!$('fail').checked || r.status!=='pass') $('rows').append(displayRow(r,i));
    });
    if(!$('rows').childElementCount) $('rows').append(el('p','全部通過。取消勾選即可查看每一題。'));
  }
  async function run() {
    if(busy) return;
    lock(true); msg('正在逐題查詢…');
    try {
      const dataset=lab.validate(data);
      report=local?await post('eval',{dataset,model:$('model').checked}):await lab.evaluate(dataset);
      const counts=Object.entries(report.counts).map(([k,v])=>lab.labels[k]+' '+v);
      msg('本次結果　'+counts.join('　·　'));
      $('source').open=false;
      render();
    } catch(e) {
      msg(e.message,true);
      $('source').open=true;
    } finally {lock(false);}
  }
  $('run').onclick=run;
  $('submit').onclick=async()=>{await run(); $('run').focus();};
  $('model').onchange=dirty;
  $('fail').onchange=render;
  $('addDoc').onclick=()=>{
    if(data.documents.length===8) return msg('文件上限 8 份。',true);
    let i=1;
    while(data.documents.some(d=>d.id==='DOC'+i)) i++;
    data.documents.push({id:'DOC'+i,title:'',text:''});
    dirty();renderEditor();
    $('documents').lastChild.querySelector('input').focus();
  };
  $('addCase').onclick=()=>{
    if(data.cases.length===24) return msg('問題上限 24 題。',true);
    data.cases.push({q:'',doc:'',needle:''});
    dirty();renderEditor();
    $('cases').lastChild.querySelector('textarea').focus();
  };
  function load(next) {
    data=next; report=null; $('fail').checked=false;
    renderEditor(); render(); $('source').open=true;
    msg('已載入題組，請重新評測。');
  }
  $('reset').onclick=()=>{if(confirm('還原題組會清除畫面上的評測與覆核紀錄。確定還原？')) load(lab.fixtures());};
  $('load').onclick=()=>$('import').click();
  $('import').onchange=async e=>{
    const file=e.target.files[0];
    e.target.value='';
    if(!file || busy) return;
    lock(true);
    try {
      if(file.size>1048576) throw new Error('題組檔案上限 1 MiB');
      const input=JSON.parse(await file.text());
      const next=lab.validate(input?.dataset ?? input);
      if(confirm('僅匯入題組。畫面上原有的結果與覆核將清除，確定載入？')) load(next);
    } catch(error) { msg(error instanceof SyntaxError?'請提供 JSON 題組。':error.message,true); }
    finally {lock(false);}
  };
  function assumption() {
    const fields=Object.fromEntries(['input','output','inputRate','outputRate'].map(k=>[k,$(k).valueAsNumber]));
    return {...fields,estimatedUSD:lab.estimate(fields)};
  }
  function cost() {
    try { $('estimate').textContent='假設模型費用　US$'+assumption().estimatedUSD.toFixed(6); }
    catch(e) { $('estimate').textContent=e.message; }
  }
  $('pricing').oninput=cost;
  $('download').onclick=()=>{
    if(!report) return;
    try {
      const blob=new Blob([JSON.stringify({...report,hypotheticalModel:assumption()},null,2)],{type:'application/json'});
      const link=el('a');
      link.download='HOVLEM-evaluation-'+Date.now()+'.json';
      link.href=URL.createObjectURL(blob);
      link.click();
      setTimeout(()=>URL.revokeObjectURL(link.href),5000);
      msg('匯出包含題組全文、來源、逐題時間、假設費率與覆核紀錄。');
    } catch(e) { $('pricing').open=true; msg(e.message,true); }
  };
  async function init() {
    renderEditor(); cost(); render();
    if (local) {
      $('back').href='https://jeffery60201-sys.github.io/hovlem-agent-os/studio/';
      $('back').textContent='↗ HOVLEM　/　Studio on Pages';
      try {
        const config=await post('config');
        $('rerank').hidden=!config.allowModel;
        $('mode').textContent=config.persistent?'本機 API · SQLite 檔案':'本機 API · 記憶體 SQLite';
      } catch {msg('本機服務無法連線。請確認啟動網址。',true);return;}
    }
    await run();
  }
  init();
})();
