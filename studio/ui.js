// SPDX-License-Identifier: MIT
'use strict';
const M=TradeStudio, steps=M.stages;
const $=id=>document.getElementById(id);
const esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=x=>x.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const usd=x=>'US$'+fmt(x);
const link=(url,label)=>'<a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+esc(label)+' ↗</a>';
const stat=x=>'<div class="stat">'+esc(x)+'</div>';
const p=x=>'<p>'+esc(x)+'</p>';
function table(head,rows) {
  const row=(values,tag)=>'<tr>'+values.map((v,i)=>'<'+tag+' data-label="'+esc(head[i])+'">'+esc(v)+'</'+tag+'>').join('')+'</tr>';
  return '<div class="sheet"><table class="'+(head.length>=4?'multi':'pair')+'"><thead>'+row(head,'th')+'</thead><tbody>'+rows.map(a=>row(a,'td')).join('')+'</tbody></table></div>';
}
let s=M.initial(),idx=Math.max(0,steps.findIndex(t=>location.hash==='#'+t.id)),image='';
const id=()=>steps[idx].id;
const firstOpen=()=>steps.slice(0,15).findIndex(t=>!s.done.includes(t.id));
const msg=(x,ok=false)=>{$('msg').textContent=x;$('msg').className=ok?'good':'bad'};
function protect(fn){return async()=>{try{await fn()}catch(e){msg(e.message);$('chooser').value=id()}}}
function button(title,fn,parent=$('extras')){
  const b=document.createElement('button');b.textContent=title;b.onclick=protect(fn);parent.append(b);return b;
}
function saveFile(name,data){
  const a=document.createElement('a');
  const u=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  a.href=u;a.download='DEMO-'+name+'.json';document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(u),4000);
}
function compare(q){
  const b=q.best;
  return (b?stat(b.name+' · '+usd(b.total))+p('到倉合計 '+usd(b.landed)+'　每需求盞 '+usd(b.each)+'　剩餘 '+b.daysLeft+' 日'):
    '<p class="warn">暫停選商 · 沒有同版且準時的報價</p>')+
    table(['工廠','版次','採購量','報價合計','到倉 USD','狀態'],q.rows.map(t=>[t.name,t.rev,t.units,fmt(t.total),fmt(t.landed),!t.current?'過期':!t.eligible?'逾期 '+(-t.daysLeft)+' 日':t===b?'優先':'可用']))+
    (b?p('加計 USD　起運 '+fmt(b.origin)+' · 保險 '+fmt(b.insurance)+' · 包裝 '+fmt(b.packing)+' · 假設稅費 '+fmt(b.duty)+' · 目的地 '+fmt(b.destination)):'');
}
function insight(){
  const d=s.data,r=M.result(d),m=r.market,w=r.b.best,sl=r.sales;
  const links=m.prices.map((v,i)=>link(d['source'+i],d['brand'+i]+' · '+usd(v))).join(' ');
  let body='';
  switch(id()){
    case 'market': case 'evidence':
      body='<small>US retail references　 /　 '+esc(d.observed)+'</small>'+stat(usd(Math.min(...m.prices))+' – '+usd(Math.max(...m.prices)))+
      p('樣本標價範圍，包含系列起價。只作陳列定位參考。')+links;
      if(id()==='evidence')body+=table(['品項','觀察'],m.prices.map((_,i)=>[d['brand'+i],d['features'+i]]));
      break;
    case 'brief':body=stat(d.buyer+' · '+d.qty.toLocaleString()+' pcs')+p('場景　'+d.placement+'　／　目標 '+usd(d.target)+' 以內')+p(d.gap);break;
    case 'keywords':body=table(['關鍵字','競品覆蓋','風格需求'],m.hits.map(h=>[h.key,h.count+'/3',h.requested?'有':'—']))+
      p('機會初篩　'+(m.untested.length?'有差異點，先請買手比較兩種樣燈。':'尚無明顯差異，先調整提案。'))+p('買方提及而樣本未見的片語　'+(m.untested.join(', ')||'無')+'。請向買方驗證。');break;
    case 'concept':body=stat(d.product+' · '+d.sku)+p(d.guide)+p(d.value)+p('待驗證差異　'+(m.untested.join(', ')||'未識別'));break;
    case 'spec':body=stat('A　'+r.first+'　→　B　'+r.sampleB)+p(d.direction)+p(d.diameter+' × '+d.height+' mm · '+d.kelvin+' K · '+d.power);break;
    case 'rfq':body=p(r.rfq)+compare(r.a);break;
    case 'cost':body=compare(r.a)+p('自訂稅率 '+d.rate+'% · '+d.taxDate+' · 僅供模擬，未查定實際稅率。')+link(d.taxLink,'查核來源')+p(d.condition);break;
    case 'selection':body=stat(d.buyer+' / '+d.product)+p(d.value)+p(d.feedback);break;
    case 'change':body=stat('Rev A　1 LED → B　'+d.led+' LEDs')+p(d.feedback)+p(r.rfq);break;
    case 'review':body=compare(r.b)+p('報價合計沿用舊案例規則。最終依整批到倉成本排序。')+
      p('預算上限 '+usd(d.target)+'／盞 · '+d.term+' · 稅率 '+d.rate+'% 為自訂情境。');break;
    case 'order':body=(w?stat(w.name+' · '+w.units+' pcs')+p(d.sku+' Rev B · '+d.led+' LEDs × '+usd(w.price)+'／盞 · 報價合計 '+usd(w.total)+' · 到倉 '+usd(w.landed)):'尚未選商')+p('預計最早到倉 '+(r.earliest||'—')+' · 約定期限 '+r.due);break;
    case 'qc':body=stat('可用 '+r.available+' / '+d.qty)+p('入庫量扣除隔離及保留數。'+(r.available<d.qty?'缺貨 '+(d.qty-r.available)+' 盞。':'足量。'));break;
    case 'ship':body=stat((r.late?'延遲':'期限內')+' · '+d.delivered)+p('到倉期限 '+r.due+' · 最早 '+(r.earliest||'待報價')+' · 結餘 '+r.balance+' 盞');break;
    case 'margin':body=w?stat('情境毛利 '+usd(r.margin[0].profit))+p('模擬銷售金額 '+usd(r.revenue)+' · 到倉支出 '+usd(w.landed)+' · 售後 '+usd(d.after))+
      table(['變動','運費情境毛利','毛利率','匯率情境成本 TWD'],r.margin.map(v=>[v.change+'%',usd(v.profit),fmt(v.pct)+'%',fmt(v.landedTWD)]))+
      p('兩種變動分開試算。CIF 情境下主運費已含在單價，獨立運費變動無影響。'):'需先取得 B 版報價。';break;
    case 'sales':body=stat(sl.score+' / 4　'+(sl.qualified?'符合 ICP':'先補齊條件'))+p('模擬英語草稿 · 不寄送')+'<pre>'+esc(sl.draft||'商機已關閉')+'</pre>'+
      link('../index.html#bd','至 BD 管理多筆商機')+p('匯入前備份現有資料，請使用獨立的示範清單。');break;
    case 'roi':body=stat('每月淨效益 NT$'+fmt(r.roi.net))+table(['人工','輔助含維護','回收期'],[[fmt(r.roi.before),fmt(r.roi.after),r.roi.months===null?'無法回收':fmt(r.roi.months)+' 個月']])+
      p('情境工時差 '+fmt(r.roi.hours)+' 小時／月。首年扣導入費 NT$'+fmt(r.roi.year)+'。未實測。');break;
  }
  $('insight').innerHTML=body;
  const errors=M.check(id(),d,r);
  const prereq=idx<15&&firstOpen()>=0&&firstOpen()<idx;
  msg(errors.join(' · ')||(prereq?'目前為試算預覽。請先確認「'+steps[firstOpen()].name+'」。':s.done.includes(id())?'本步已確認。修改會使相關覆核失效。':'欄位已通過檢查，待人工確認。'),!errors.length&&!prereq);
}
function rail(){
  const el=$('rail');el.replaceChildren();$('chooser').replaceChildren();
  steps.forEach((t,i)=>{
    const section={0:'01　Market',4:'02　Development',6:'03　Sourcing',11:'04　Fulfillment',15:'Tools'}[i];
    if(section){const h=document.createElement('div');h.className='group';h.textContent=section;el.append(h)}
    const tag=s.done.includes(t.id)?'✓':i>=15?'＋':String(i+1).padStart(2,'0');
    const b=button('',()=>go(i),el);b.innerHTML='<span>'+tag+'</span>'+t.name;b.setAttribute('aria-current',String(i===idx));b.dataset.step=t.id;
    $('chooser').add(new Option(tag+'　'+t.name,t.id,false,i===idx));
  });
  const a=document.createElement('a');a.href='../eval/index.html';a.textContent='＋　AI 評測 ↗';el.append(a);
  const count=steps.slice(0,15).filter(t=>s.done.includes(t.id)).length;
  $('count').textContent=count+' / 15 已確認';document.querySelector('progress').value=count;
  $('resume').textContent=count===15?'檢視結案 →':count?'繼續演練 →':'開始演練 →';
}
function sync(){
  const data={};for(const f of steps[idx].fields)data[f.key]=$('in-'+f.key).value;
  const n=s.log.length;M.edit(s,id(),data);if(n!==s.log.length){rail();if(id()==='change')$('in-approvedSample').value=s.data.approvedSample}insight();
}
function go(i,skip=false){
  if(!skip)sync();idx=i;
  if(location.hash!=='#'+id())try{history.replaceState(null,'','#'+id())}catch{}
  render();$('desk').scrollIntoView();
}
function attachment(){
  const b=$('extras');b.innerHTML='<div class="inputFiles fields"><label>市場參考圖（JPG / PNG，限 4 MB）<input id="pic" type="file" accept="image/png,image/jpeg"></label><label>風格文字（UTF-8，最多 2,000 字）<input id="txt" type="file" accept=".txt"></label><img id="preview" class="wide" alt="本機參考圖"></div>';
  if(image)$('preview').src=image;
  $('pic').onchange=protect(async()=>{
    const f=$('pic').files[0];if(!f)return;
    if(f.size>4*1024**2||!['image/jpeg','image/png'].includes(f.type))throw Error('限 4 MB 以內 JPG 或 PNG');
    const img=new Image(),url=URL.createObjectURL(f);img.src=url;
    try{await img.decode()}catch{URL.revokeObjectURL(url);throw Error('圖片無法解碼')}
    if(image)URL.revokeObjectURL(image);image=url;if($('preview'))$('preview').src=image;
  });
  $('txt').onchange=protect(async()=>{
    const f=$('txt').files[0];if(!f)return;if(f.size>8000)throw Error('檔案過大');
    const v=(await f.text()).replace(/\r\n?/g,'\n');if(v.length>2000||!v.trim())throw Error('文字過長或空白');
    if($('in-guide')){$('in-guide').value=v;sync()}
  });
}
function render(){
  rail();const t=steps[idx];
  $('eyebrow').textContent=(idx<15?String(idx+1).padStart(2,'0')+'　/　':'')+t.en;
  $('name').textContent=t.name;
  $('tip').textContent=t.tip;
  $('approve').textContent=idx===14?'確認結案':idx>=15?'確認試算':'確認並繼續 →';
  $('fields').replaceChildren();$('extras').replaceChildren();
  if(['market','brief'].includes(id())){
    attachment();
    if(id()==='market')$('txt').parentElement.remove();
  }
  const quick=document.createElement('div');quick.className='fast';$('extras').append(quick);
  if(id()==='review'){
    for(const [n,label] of [[0,'全部舊版'],[1,'收到第一家 B 版'],[3,'收到全部 B 版']])
      button(label,()=>{for(let k=0;k<3;k++)$('in-ver'+k).value=k<n?'B':'A';sync()},quick).dataset.batch=n;
  }
  if(id()==='order')button('帶入建議數量',()=>{const w=M.result(s.data).b.best;if(!w)throw Error('尚無有效報價');$('in-poQty').value=w.units;sync()},quick);
  if(id()==='sales')button('下載 BD 商機 JSON',()=>{sync();saveFile('CRM',M.sales(s.data).backup)},quick);
  t.fields.forEach((f,i)=>{
    const size={evidence:4,rfq:7,review:2}[id()];
    if(size&&i%size===0){const h=document.createElement('div');h.className='divider';h.textContent=id()==='evidence'?'Reference 0'+(i/size+1):s.data['vendor'+i/size];$('fields').append(h)}
    const label=document.createElement('label');label.textContent=f.label;
    if(['area','url'].includes(f.kind))label.className='wide';
    const el=document.createElement(f.kind==='area'?'textarea':f.options?'select':'input');el.id='in-'+f.key;
    if(f.options)for(const v of f.options)el.add(new Option(v,v));
    else if(f.kind!=='area')el.type=f.kind;
    if(f.kind==='number'){el.min=f.min;el.max=f.max;el.step=10**-f.precision;}
    el.value=s.data[f.key];el.required=true;
    el.oninput=()=>msg('尚未驗證，按「驗證與重算」更新結果。');
    el.onchange=protect(sync);label.append(el);$('fields').append(label);
  });
  insight();
}
$('approve').onclick=protect(()=>{sync();M.approve(s,id());if(idx<14)go(idx+1,true);else{rail();insight();msg(idx===14?'15 步已確認，可匯出完整紀錄。':'已確認試算。',true)}});
$('calculate').onclick=protect(()=>{sync();$('insight').scrollIntoView({block:'center'})});
$('download').onclick=protect(()=>{sync();saveFile(id(),M.report(s,id()))});
$('export').onclick=protect(()=>{sync();saveFile('Harbor',{version:1,simulation:true,...s,stages:steps.map(t=>M.report(s,t.id))})});
$('import').onclick=()=>$('restore').click();
$('restore').onchange=protect(async()=>{
  const file=$('restore').files[0];$('restore').value='';if(!file)return;
  if(file.size>10000000)throw Error('請載入 10 MB 內的完整演練 JSON');
  const data=JSON.parse(await file.text());if(data?.version!==1||data.simulation!==true)throw Error('請使用整份演練匯出檔');
  const d=M.validate(data.data);M.result(d);
  if(!confirm('取代本次內容？只載入輸入值，所有確認及 B 版報價均需重核。'))return;
  s=M.initial();s.data=d;for(let k=0;k<3;k++)d['ver'+k]='A';clearImage();go(0,true);msg('已載入，請重新覆核。',true);
});
function clearImage(){if(image)URL.revokeObjectURL(image);image=''}
$('reset').onclick=()=>{if(confirm('清空本次輸入和覆核紀錄？')){s=M.initial();clearImage();go(0,true)}};
$('chooser').onchange=protect(()=>go(steps.findIndex(t=>t.id===$('chooser').value)));
$('jump').onclick=protect(()=>go(10));
$('resume').onclick=protect(()=>{sync();go(firstOpen()<0?14:firstOpen(),true)});
$('audit').onclick=()=>{$('entries').textContent=s.log.map(v=>v.seq+'  '+v.at+'  '+v.id+' / '+v.action+'\n'+JSON.stringify(v.details)).reverse().join('\n\n')||'尚無變更。';$('history').showModal()};
$('close').onclick=()=>$('history').close();
render();
if(idx>0)$('desk').scrollIntoView();
window.addEventListener('hashchange',()=>{const i=steps.findIndex(t=>'#'+t.id===location.hash);if(i>=0)protect(()=>go(i))()});