// SPDX-License-Identifier: MIT
// Shared offline / Node domain. All parties, quotes and process values are fictional.
(function () {
'use strict';
const node = typeof module !== 'undefined' && module.exports;
const engine = node ? require('../engine') : globalThis.QuoteEngine;
const revisions = node ? require('../case/review') : globalThis.RevisionCase;
const crm = node ? require('../pipeline') : globalThis.Pipeline;
const offerSeed = revisions.start().rows;
const date = '2027-01-01';
const text = (key,label,value,kind='text') => ({key,label,value,kind});
const num = (key,label,value,min=0,max=1e6,precision=2) => ({key,label,value,kind:'number',min,max,precision});
const int = (k,l,v,min=0,max=1e6) => num(k,l,v,min,max,0);
const pick = (k,l,v,options) => ({key:k,label:l,value:v,kind:'select',options});
const note = (k,l,v) => text(k,l,v,'area');
const stages = [];
function stage(id,name,en,tip,fields) { stages.push({id,name,en,tip,fields}); }
stage('market','市場研究','Market intelligence','鎖定使用情境，先把待驗證的假設和已觀察的事實分開。',[
  text('scope','市場與通路','US · Specialty home & gift stores'),
  text('observed','資料查閱日',date,'date'),
  note('problem','買方要解決的問題','玄關陳列需要溫暖的光，不留電線，也不必另外搭配蠟燭。'),
  note('gap','商品缺口假設','測試介於小型充電燈與大型桌燈之間的古銅色直紋玻璃款。需要買手選樣驗證。'),
  note('kill','停止條件','若樣燈可見光點、提把遮光或實測包裝保護不足，先改樣。')
]);
const samples = [
  ['Allsop · Moondrop',69.99,'brushed brass · warm LED · glass · rechargeable · 5.7 × 5.3 in','https://allsopgarden.com/collections/lighting/products/moondrop-lantern-rechargeable-glass-led-lantern'],
  ['Simple Designs · LD1066-ABS-LB',79.99,'antique brass · glass · LED bulb · USB port · table lamp · 18.8 in','https://www.homedepot.com/p/331390252'],
  ['Pottery Barn · Brass Goleta',39.50,'brass · glass · candle sold separately · indoor · range $39.50–79','https://www.potterybarn.com/products/goleta-lantern/?subGroupId=goleta-lantern-SPAF-color-brass-color']
];
stage('evidence','競品證據','Assortment review','三個相鄰品類的網站快照。Goleta 記錄系列起價，尺寸和供電不同，不據此推估需求或批發成本。',samples.flatMap(([n,p,f,u],i)=>[
  text('brand'+i,'商品 '+(i+1),n),num('retail'+i,'頁面價格 · USD',p,0.01),
  note('features'+i,'材質、功能及可比限制',f),text('source'+i,'原始商品頁',u,'url')
]));
stage('brief','買家風格需求','Buyer brief','模擬進口商選品會議。可貼上風格文字或載入本機文字檔，圖片僅供本次目視比對。',[
  text('buyer','虛構買家','Demo Home Buyer'),text('placement','陳列位置','Indoor entry console'),
  note('guide','Style guide','Antique brass, fluted glass, warm LED light. Hide the diode behind a single diffuser. No visible cord.'),
  int('qty','需求量 · 盞',1200,1),int('deadline','初次到貨期限 · 日',45,1,3650),
  num('target','買方到倉預算上限 · USD／盞',9,0.01)
]);
stage('keywords','關鍵字與機會','Keyword fit','以下以英文片語在競品筆記與需求中的出現次數做篩選。它無法代表搜尋量或成交機率。',[
  note('keywords','以半形逗號分隔','antique brass, glass, LED, rechargeable, fluted glass, candle'),
  note('plan','買手訪談問題','Would you test a cordless lantern with a fluted glass shade next to your candle holders?')
]);
stage('concept','商品概念','Product concept','將買方視覺要求轉成設計師和工廠都能討論的指引。',[
  text('product','提案名稱','Harbor No. 12'),text('sku','開發編號','LT-12'),
  note('direction','造型與光學','拱形提把、旋壓階梯頂蓋、直紋圓筒玻璃。用霧面內管遮住光點，保留細長的暖光。'),
  note('value','英文買家提案','A soft pool of light for a narrow console. Ribbed glass catches the glow while a brushed metal cap hides the light source.')
]);
stage('spec','產品規格','Development studio','Rev A 採單顆 LED。打樣日程獨立於採購單成立後的交貨天數，所有尺寸與性能均待驗樣。',[
  num('height','含提把高度 · mm',305,1,3000),num('diameter','底座直徑 · mm',128,1,2000),
  text('material','材料','Steel, fluted glass, frosted PC tube'),text('finish','表面工藝','Spun steel · brushed antique brass finish'),
  int('kelvin','目標色溫 · K',2400,1000,10000),text('power','供電／開關','3 × AA, batteries excluded · rotary switch'),
  note('pack','包裝與驗證要求','紙漿端托固定玻璃，提把加護套，單入瓦楞盒。試裝、落摔及玻璃破損檢查待實測。'),
  text('start','開發起日','2027-01-05','date'),int('sampleDays','首樣天數',12,1,365),int('revDays','修樣天數',7,1,365)
]);
stage('rfq','工廠詢價','Request for quotation','沿用原版三家虛構供應商條件。每家以同一貿易條件報價，總運費及開辦費均以美元計。',offerSeed.flatMap((o,i)=>[
  text('vendor'+i,'工廠 '+(i+1),o.name),num('unit'+i,'Rev A · USD／盞',o.price,.0001,100000,4),
  int('moq'+i,'MOQ',o.moq,1),num('freight'+i,'主運費 · 整批',o.freight),num('setup'+i,'開辦費 · 整批',o.setup),
  int('lead'+i,'生產日',o.lead,0,3650),int('transit'+i,'運輸日',o.transit,0,3650)
]));
stage('cost','到岸成本','Landed cost','切換條件時請同步調整報價。EXW 另加起運地費用，FOB 另加主運費與保險，CIF 已含主運費與保險。加購包裝另列。',[
  pick('term','統一報價條件','FOB',['EXW','FOB','CIF']),text('place','指定地點與目的地','Origin port → Los Angeles'),
  num('origin','起運地費用 · USD／批',100),num('insurance','保險 · USD／批',30),num('dest','目的港及內陸 · USD／批',180),
  num('packing','額外包裝 · USD／盞',0.35),num('fx','TWD／USD',32,0.0001,10000,4),
  num('basis','假設完稅基礎 · USD／盞',5,0.01),num('rate','假設合併稅率 · %',5,0,1000,3),
  text('taxLink','稅則查核入口','https://hts.usitc.gov/','url'),text('taxDate','情境日期',date,'date'),
  note('condition','適用條件與來源','5% 僅為本例自訂壓力測試。僅用於此模擬批次，美國進口分類、原產地、附加稅及生效日均待確認。')
]);
stage('selection','買家選款','Buyer selection','保留選樣理由。只有模擬買方選中概念後才能繼續修樣。',[
  pick('choice','模擬買家決定','選中修樣',['選中修樣','暫緩','未選中']),
  note('feedback','買手意見','Keep the warm brass finish. Can you even out the light at the top and bottom of the glass?'),
  text('sample','選樣紀錄','S1 · finish accepted, uneven glow')
]);
stage('change','規格變更','Revision B','切換為雙 LED 後要重新收報價。若舊單仍在，先回到報價覆核檢查版次。',[
  text('revision','變更單號','ECO-02'),int('led','Rev B · LED 顆數',2,2,12),
  note('change','修樣指示','保留霧面內管，改為上下光源，核對亮度、耗電、溫升與電池盒空間。'),
  pick('approvedSample','修樣結果（模擬）','已確認',['已確認','待確認','退修']),
  int('daysB','新到貨期限 · 日',50,1,3650)
]);
stage('review','報價再審','Quote review','用下方按鈕模擬收回一份或全部新報價，亦可逐筆填寫。原案例每顆燈加 US$0.20，實務須重新議價。',offerSeed.flatMap((o,i)=>[
  pick('ver'+i,'回覆 '+(i+1)+' · 版次','A',['A','B']),num('reprice'+i,'B 版新單價 · USD',Number((o.price+.2).toFixed(2)),.0001,100000,4)
]));
stage('order','模擬採購單','Purchase order','僅供本機演練。系統選取符合版次與交期、含附加費最低者，數量採需求及 MOQ 較大者。',[
  text('po','模擬 PO 編號','SIM-1200-B'),text('issued','模擬建單日','2027-02-01','date'),
  int('poQty','PO 數量',1200,1),text('reviewer','覆核角色代號','Reviewer B')
]);
stage('qc','驗貨與庫存','Inspection & stock','核對合格入庫量。抽檢只示範此案例自訂規則，實際允收標準待買方確認。',[
  int('received','本批入庫量',1200),int('sampleN','檢驗數',80,1),int('defects','待隔離不合格數',0),
  int('allowed','允收上限 · 件',0),int('reserved','其他訂單已保留量',0),
  note('inspection','驗貨紀錄','模擬核對雙光源、色溫、玻璃、包裝與外箱標記。')
]);
stage('ship','物流履約','Control tower','只允許整批履約。出貨量不得超過可用庫存。延遲時先記錄買方同意的新日期。',[
  text('shipment','模擬運單','DEMO-LAX-01'),text('route','倉儲及配送','Los Angeles · Dock B · Route 2'),
  int('shipQty','出貨量',1200,1),text('eta','預計到倉','2027-03-23','date'),
  pick('delay','延誤處置','待協調',['待協調','模擬買方同意延期']),pick('delivered','履約狀態','已簽收',['待出貨','在途','已簽收'])
]);
stage('margin','毛利分析','Margin sensitivity','保守地把整批採購支出都分攤給本次交付，超購餘料未入帳。未扣營業費用與所得稅。',[
  num('sell','模擬到倉售價 · USD／盞',8.75,0.01),num('after','售後準備 · USD／批',60),
  num('stress','運費或匯率變動 · %',10,0,100),note('decision','決策與下一步','先向供應商取得雙光源報價有效期，再確認交期緩衝與驗樣紀錄。')
]);
stage('sales','海外客戶與 ICP','Global sales intelligence','模擬客戶研究。選擇適配條件，產生可匯回 BD 的單筆商機與英文草稿。請只使用虛構代號。',[
  text('account','虛構帳戶','Demo Home Buyer'),pick('type','通路','Importer',['Importer','Agent','Retailer']),
  text('line','產品線','Tabletop lighting and home accents'),note('research','研究依據（自訂情境）','模擬型錄含桌面燈與金屬燭台，待確認進貨季節與現有代理區域。'),
  ...['同品類','可承接 MOQ','採購期吻合','已確認代理權或直接採購權'].map((k,i)=>pick('fit'+i,k,i===3?'待查':'符合',['符合','待查','不符'])),
  pick('phase','CRM 階段','contacted',crm.stages),text('follow','下次跟進日','2027-01-15','date'),text('action','下一步','Confirm assortment and buying window')
]);
stage('roi','效益試算','Business ROI simulator','所有數值均為可替換的假設。錯誤成本僅填額外損失以免重複計算工時。',[
  int('volume','每月案件數',100),num('wage','完全人力成本 · TWD／時',350),
  num('manual','人工 · 分／案',30),num('assist','輔助 · 分／案',18),
  num('err1','人工錯誤率 · %',4,0,100),num('err2','輔助錯誤率 · %',2,0,100),
  num('loss','每次錯誤損失 · TWD',300),num('initial','導入費 · TWD',12000),num('monthly','維護及模型 · TWD／月',1000)
]);

const byId = id => stages.find(s => s.id===id);
const fields = stages.flatMap(s=>s.fields);
const initial = () => ({data:Object.fromEntries(fields.map(f=>[f.key,f.value])),done:[],log:[]});
function parse(f,x) {
  if (f.kind==='number') {
    if(!['string','number'].includes(typeof x) || !/^\d+(\.\d+)?$/.test(String(x)) ||
      +x<f.min || +x>f.max || (String(x).split('.')[1]||'').length>f.precision)
      throw Error(f.label+' 須在 '+f.min+' 至 '+f.max+'，'+(f.precision?'最多 '+f.precision+' 位小數':'限整數'));
    return Number(x);
  }
  if(typeof x!=='string' || !x.trim() || x.length>(f.kind==='area'?2000:f.kind==='url'?700:80) ||
    /[\p{Cc}\p{Bidi_Control}]/u.test(f.kind==='area'?x.replace(/[\r\n]/g,''):x)) throw Error('請檢查 '+f.label+' 內容或長度');
  x=x.trim();
  if(f.options && !f.options.includes(x)) throw Error(f.label+' 選項無效');
  if(f.kind==='url') {
    let u;
    try {u=new URL(x);} catch {}
    if(!u || u.protocol!=='https:' || u.username || u.password || !u.hostname.includes('.') || /[\s\\]/.test(x) || /^[0-9.]+$|\.(?:local|localhost)\.?$/i.test(u.hostname)) throw Error(f.label+' 需為公開 HTTPS 網址');
  }
  if(f.kind==='date') crm.shift(x,0);
  return x;
}
function validate(input) {
  return Object.fromEntries(fields.map(f=>[f.key,parse(f,input[f.key])]));
}
function market(d) {
  const keys=[...new Set(d.keywords.toLowerCase().split(/[,，\n]/).map(s=>s.trim()).filter(Boolean))];
  const notes=samples.map((_,i)=>d['features'+i].toLowerCase());
  const hits=keys.map(key=>({key,count:notes.filter(t=>t.includes(key)).length,requested:d.guide.toLowerCase().includes(key)}));
  return {hits,untested:hits.filter(r=>r.requested&&!r.count).map(r=>r.key),prices:samples.map((_,i)=>d['retail'+i])};
}
const money=n=>Math.round(n*100)/100;
function quotes(d,b=false) {
  const deadline=b?d.daysB:d.deadline;
  const raw=offerSeed.map((o,i)=>({
    name:d['vendor'+i],id:o.id,price:b&&d['ver'+i]==='B'?d['reprice'+i]:d['unit'+i],
    moq:d['moq'+i],freight:d.term==='CIF'?0:d['freight'+i],setup:d['setup'+i],
    lead:d['lead'+i],transit:d['transit'+i]
  }));
  const result=engine.analyze({title:d.product,quantity:d.qty,deadline,quotes:raw});
  const rows=result.rows.map((r,i)=>{
    const q=raw[i], rev=b?d['ver'+i]:'A', current=!b||rev==='B';
    const packing=money(r.units*d.packing),duty=Number((BigInt(r.units)*BigInt(Math.round(d.basis*100))*BigInt(Math.round(d.rate*1000))+50000n)/100000n)/100;
    const origin=d.term==='EXW'?d.origin:0,insurance=d.term==='CIF'?0:d.insurance;
    const landed=money(r.total+packing+duty+origin+insurance+d.dest);
    return {...q,...r,rev,current,eligible:current&&r.eligible,origin,insurance,packing,duty,destination:d.dest,landed,
      each:landed/d.qty,twd:money(landed*d.fx)};
  });
  const best=rows.filter(r=>r.eligible).sort((a,b)=>a.landed-b.landed)[0]||null;
  return {rows,best,deadline};
}
function sales(d) {
  const fit=[d.fit0,d.fit1,d.fit2,d.fit3];
  const deal=crm.normalize({id:'SIM-LT12',company:d.account,product:d.product,market:'US',need:d.line,
    stage:d.phase,date:d.follow,next:d.action,notes:[d.type,d.research,fit.join('/')].join('\n').slice(0,2000)});
  const score=fit.filter(x=>x==='符合').length;
  return {score,qualified:score===4,deal,draft:crm.draft(deal),backup:crm.snapshot([deal])};
}
function roi(d) {
  const cost=(minutes,error)=>d.volume*(minutes*d.wage/60+error*d.loss/100);
  const before=money(cost(d.manual,d.err1)),after=money(cost(d.assist,d.err2)+d.monthly);
  const net=money(before-after);
  return {before,after,net,months:net>0?d.initial/net:null,year:money(12*net-d.initial),hours:d.volume*(d.manual-d.assist)/60};
}
function result(d) {
  const a=quotes(d),b=quotes(d,true),w=b.best;
  const available=d.received-d.defects-d.reserved;
  const due=crm.shift(d.issued,d.daysB), earliest=w?crm.shift(d.issued,w.lead+w.transit):null;
  const first=crm.shift(d.start,d.sampleDays),sampleB=crm.shift(first,d.revDays);
  const revenue=money(d.sell*d.shipQty);
  const margin=w?[0,d.stress,-d.stress].map(change=>{
    const cost=money(w.landed+w.freight*change/100+d.after);
    return {change,cost,profit:money(revenue-cost),pct:100*(revenue-cost)/revenue,
      landedTWD:money(w.landed*d.fx*(1+change/100))};
  }):[];
  const rfq='Please quote '+d.qty.toLocaleString('en-US')+' units of '+d.sku+' ('+d.product+'), '+d.term+' / '+d.place+
    '. Please confirm the MOQ, setup, shipping and lead time for Rev A (one LED) and Rev B ('+d.led+' LEDs) separately. Please confirm the new sample date and any changes to power, packaging and unit cost. This is an inquiry only.';
  return {market:market(d),first,sampleB,a,b,rfq,available,due,earliest,late:d.eta>due,
    balance:available-(d.delivered==='待出貨'?0:d.shipQty),revenue,margin,roi:roi(d),sales:sales(d)};
}
function check(id,d,r=result(d)) {
  const err=[],need=(ok,msg)=>{if(!ok)err.push(msg)};
  if(id==='evidence')need(new Set(samples.map((_,i)=>d['source'+i])).size===3,'請提供三個不同來源');
  if(id==='keywords')need(r.market.hits.length>=2,'請輸入至少兩組不同關鍵字');
  if(id==='rfq')need(new Set([d.vendor0,d.vendor1,d.vendor2].map(x=>x.toLowerCase())).size===3,'工廠代號不可重複');
  if(id==='cost')need(r.a.best,'沒有符合原交期的報價，請協調交期');
  if(id==='selection')need(d.choice==='選中修樣','尚未選中，請回到概念評估');
  if(id==='change')need(d.approvedSample==='已確認','修樣尚未核可');
  if(id==='review'){
    need(r.b.rows.some(t=>t.current),'尚無 B 版報價，請重新詢價');
    if(r.b.rows.some(t=>t.current))need(r.b.best,'B 版均超過交期，請協調日期');
    if(r.b.best)need(r.b.best.each<=d.target,'超出買方預算，請重新議價或調整預算');
  }
  if(id==='order'){
    need(r.b.best&&r.b.best.units===d.poQty,'PO 數量應等於已覆核的採購量');
    need(d.issued>=r.sampleB,'建單日早於修樣完成日');
  }
  if(id==='qc'){
    need(d.received<=d.poQty,'入庫量超過 PO');
    need(d.sampleN<=d.received&&d.defects<=d.sampleN&&d.allowed<=d.sampleN,'檢驗數、允收數或不合格數不合理');
    need(d.defects<=d.allowed,'不合格數超標，暫停出貨');
    need(r.available>=d.qty,'庫存不足，請補貨或解除保留');
  }
  if(id==='ship'){
    need(d.shipQty===d.qty&&r.available>=d.shipQty,'數量與買方要求不符或庫存不足');
    need(r.earliest&&d.eta>=r.earliest,'到倉日早於工廠可交付日');
    need(!r.late||d.delay==='模擬買方同意延期','晚於期限，請先協調');
    need(d.delivered==='已簽收','尚未簽收，無法結案');
  }
  if(id==='margin')need(r.margin.length,'請先取得有效報價');
  return err;
}
function entry(s,id,action,details) {
  s.log.push({seq:s.log.length+1,at:new Date().toISOString(),id,action,details});
}
function edit(s,id,values) {
  const i=stages.findIndex(t=>t.id===id);
  if(i<0)throw Error('未知步驟');
  const next={...s.data},changes={};
  for(const f of stages[i].fields)if(Object.hasOwn(values,f.key)){
    const v=parse(f,values[f.key]);
    if(v!==s.data[f.key]) { changes[f.key]=[s.data[f.key],v];next[f.key]=v; }
  }
  if(!Object.keys(changes).length)return;
  // A different spec or costing basis requires a fresh revision acknowledgement.
  if((i<9 && (s.done.includes('change') || [0,1,2].some(k=>s.data['ver'+k]==='B'))) ||
     (id==='change' && (changes.led || changes.change || changes.revision))) next.approvedSample='待確認';
  if(i<=9) for(let k=0;k<3;k++)next['ver'+k]='A';
  result(next);
  s.data=next;
  s.done=s.done.filter(v=>i>=15?v!==id:stages.findIndex(t=>t.id===v)<i || v==='roi' || (v==='sales'&&id!=='concept'));
  entry(s,id,'edit',changes);
}
function approve(s,id) {
  const i=stages.findIndex(t=>t.id===id);
  if(i<0)throw Error('未知步驟');
  if(s.done.includes(id))return;
  if(i<15&&i>0&&!s.done.includes(stages[i-1].id))throw Error('請先依序確認前置步驟');
  const d=validate(s.data),r=result(d),errors=check(id,d,r);
  if(errors.length)throw Error(errors.join(' · '));
  s.done.push(id);
  entry(s,id,'confirm',id==='review'||id==='order'?{supplier:r.b.best.name,units:r.b.best.units,landed:r.b.best.landed}:true);
}
function report(s,id) {
  const d=validate(s.data),r=result(d),t=byId(id);
  const output={market:r.market,evidence:r.market,brief:r.market,keywords:r.market,concept:d.value,
    spec:{first:r.first,sampleB:r.sampleB},rfq:{draft:r.rfq,quotes:r.a},cost:r.a,selection:d.feedback,
    change:{request:r.rfq,old:r.a},review:r.b,order:{best:r.b.best,due:r.due},qc:{available:r.available},
    ship:{due:r.due,earliest:r.earliest,late:r.late,balance:r.balance},margin:{revenue:r.revenue,scenarios:r.margin},sales:r.sales,roi:r.roi};
  return {simulation:true,notice:'Training only. No order, payment or message. Duty rate is hypothetical.',id,confirmed:s.done.includes(id),
    inputs:Object.fromEntries(t.fields.map(f=>[f.key,d[f.key]])),output:output[id],issues:check(id,d,r),confirmedStages:s.done.slice()};
}
const api={stages,initial,validate,market,quotes,sales,roi,result,check,edit,approve,report};
if(node) module.exports=api; else globalThis.TradeStudio=api;
})();