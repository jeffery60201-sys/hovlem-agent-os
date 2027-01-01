// SPDX-License-Identifier: MIT
// Every role receives one handoff, reads its own inputs and proposes an action.
// A model may challenge that action. It cannot overwrite a failed tool check.
(function(root,make){
  'use strict';
  if(typeof module==='object'&&module.exports){
    module.exports=make(require('../quote-lab/core.js'),require('../receipts/ledger.js'));
  }else root.TeamRoles=make(root.QuoteLab,SplitReceipts);
})(globalThis,function(lab,receipts){
  'use strict';
  const usd=c=>'US$'+Math.floor(c/100).toLocaleString('en-US')+'.'+String(c%100).padStart(2,'0');
  const line=(label,value)=>({label,value:String(value)});
  const option=(id,label)=>({id,label});
  const stop=option('ESCALATE','Pause for clarification or review');
  const order=['sales','sourcing','pricing','quality','logistics'];
  const names=['海外業務','採購','報價','品管','物流'];
  const fields=[
    ['intent','warehouseDays'],['fastRevision'],['sellCents'],['inspection','major','critical'],['receivedA','makeup']
  ];
  fields.forEach(Object.freeze);
  [fields,order,names,stop].forEach(Object.freeze);
  function sample(){
    return {intent:'confirmed',warehouseDays:45,fastRevision:'B',sellCents:875,
      inspection:1,major:1,critical:0,receivedA:700,makeup:0};
  }
  function validate(obj){
    if(!obj||typeof obj!=='object'||Array.isArray(obj)||
        Object.keys(obj).sort().join('|')!==fields.flat().sort().join('|'))throw Error('Invalid input fields');
    if(!['confirmed','conditional','option','conflict'].includes(obj.intent)||
        !['A','B'].includes(obj.fastRevision))throw Error('Invalid request or revision');
    for(const [key,min,max] of [['warehouseDays',1,365],['sellCents',1,100000],['inspection',1,999],
      ['major',0,80],['critical',0,80],['receivedA',1,700],['makeup',0,700]]){
      if(!Number.isSafeInteger(obj[key])||obj[key]<min||obj[key]>max)throw Error('Invalid '+key);
    }
    if(obj.major+obj.critical>80)throw Error('Inspection counts exceed the sample');
  }
  function packet(role,goal,observations,choices){
    return {role,goal,observations,choices:[...choices,stop]};
  }
  function sales({intent,warehouseDays}){
    const request={
      confirmed:'We confirm LT-12 Rev B with two warm-white LEDs. Please requote 1,200 units.',
      conditional:'Please switch 1,200 LT-12 units to Rev B with two LEDs only if the store test passes. Results are pending.',
      option:'How much extra would two LEDs cost on 1,200 LT-12 units? Option only. Leave our current order unchanged.',
      conflict:'Our LT-12 Rev B order says 1,200 units with two LEDs, but the buyer sheet says 900. We have not resolved this.'
    }[intent];
    const email=request+' Target warehouse arrival is within '+warehouseDays+' calendar days.';
    const refs=lab.search({question:'LT-12 B 版燈數與數量',revision:'B'});
    const ready=intent==='confirmed'&&refs.status==='FOUND';
    const action=ready?'OPEN_RFQ':intent==='option'?'SEPARATE_OPTION':'ESCALATE';
    const note={conditional:'買家仍在等門市測試結果，請取得正式確認。',option:'選配詢價需要獨立處理，原單保持不變。',conflict:'採購單與買家的數量不一致，請先確認。'}[intent];
    const draft=ready?
      'Please quote 1,200 LT-12 Rev B lanterns with two warm-white LEDs each, FOB Yantian in USD. Please confirm your factory lead time and quote validity.':
      intent==='option'?'We’ll review the two-LED option separately and keep your current order unchanged.':
      intent==='conflict'?'Could you confirm the final LT-12 quantity, 900 or 1,200 units?':
      'Could you confirm whether the store test has passed and you would like us to request a revised quote?';
    return {action,decision:ready?'DONE':'HOLD',summary:ready?'買家已確認 B 版雙燈，將需求交給採購。':note||'找不到最新規格，暫停交接。',
      details:[line('買家原信',email),line('規範依據',refs.citations.map(x=>x.id+' '+x.section).join(' · '))],
      draft,draftFor:ready?'給工廠的詢價草稿':'給買家的確認草稿',
      handoff:ready?{sku:'LT-12',revision:'B',leds:2,quantity:1200,warehouseDays,terms:'FOB Yantian',currency:'USD'}:null,
      packet:packet('sales','Open an RFQ for a confirmed revision only. Keep hypothetical requests separate.',{email},
        [option('OPEN_RFQ','Request a revised supplier quote'),option('SEPARATE_OPTION','Handle a standalone price option without changing this order')])};
  }
  function sourcing({fastRevision},brief){
    const fast=lab.sample.replace('Q-1042','Q-1048').replace('5.40','5.55').replace('6480.00','6660.00')
      .replace('35 days','30 days').replace('Revision: B','Revision: '+fastRevision)
      .replace('LEDs: 2','LEDs: '+(fastRevision==='B'?2:1));
    const offers=[lab.sample,fast].map(text=>{
      const check=lab.review({text,warehouseDays:brief.warehouseDays}),q=check.quote;
      const eligible=check.status==='REVIEW'&&brief.quantity===q.quantity&&brief.sku===q.sku&&brief.leds===q.leds&&
        brief.revision===q.revision&&brief.terms===q.terms;
      return {...q,arrivalDays:check.arrivalDays,bufferDays:check.bufferDays,eligible,issues:check.issues};
    });
    const best=offers.filter(o=>o.eligible).sort((a,b)=>a.totalCents-b.totalCents)[0];
    return {action:best?best.id:'ESCALATE',decision:best?'DONE':'HOLD',
      summary:best?'選用 '+best.id+'，第 '+best.arrivalDays+' 天到倉，緩衝 '+best.bufferDays+' 天。':'沒有同時符合規格和交期的報價，需重新詢價。',
      details:offers.map(o=>line(o.id+' · '+o.revision+' 版',usd(o.unitCents)+'／件 · 第 '+o.arrivalDays+' 天到倉 · '+
        (o.eligible?'合格':o.issues.join(' ')))),
      handoff:best?{...brief,quoteId:best.id,unitCents:best.unitCents,totalCents:best.totalCents,arrivalDays:best.arrivalDays}:null,
      packet:packet('sourcing','Choose the lowest total among quotes meeting the revision, quantity and warehouse deadline.',
        {brief,offers:offers.map(({id,revision,leds,quantity,totalCents,arrivalDays,terms})=>({id,revision,leds,quantity,totalCents,arrivalDays,terms}))},
        offers.map(o=>option(o.id,'Select quote '+o.id)))};
  }
  function pricing({sellCents},offer){
    const overheadCents=70, cost=offer.totalCents+overheadCents*offer.quantity;
    const revenue=sellCents*offer.quantity, gross=revenue-cost;
    // Compare unrounded integer amounts. Only the display rounds the percentage.
    const enough=gross*100>=revenue*25;
    const floor=Math.ceil(cost*100/(75*offer.quantity));
    return {action:enough?'REVIEW_PRICE':'REPRICE',decision:enough?'REVIEW':'HOLD',
      summary:enough?'預估毛利達標，請人工確認報價及模擬訂單。':'預估毛利低於 25%，需重新議價或調整售價。',
      details:[line('模擬營收',usd(revenue)),line('含預留成本',usd(cost)+' · 每件另計 '+usd(overheadCents)),
        line('預估毛利',usd(Math.abs(gross))+(gross<0?' 虧損':'')+' · '+(gross*100/revenue).toFixed(2)+'%'),
        line('最低售價',usd(floor)+'／件，毛利門檻 25%')],
      draft:enough?'For your review, our proposed price for 1,200 LT-12 Rev B lanterns is USD '+(sellCents/100).toFixed(2)+
        ' per unit, FOB Yantian. Timing is subject to final confirmation.':'',
      draftFor:'給買家的報價草稿',
      handoff:enough?{sku:offer.sku,revision:offer.revision,quantity:offer.quantity,quoteId:offer.quoteId,
        leds:offer.leds,warehouseDays:offer.warehouseDays,arrivalDays:offer.arrivalDays}:null,
      packet:packet('pricing','Advance to human review only if gross margin is at least 25% of revenue.',
        {quantity:offer.quantity,sellCents,unitCents:offer.unitCents,overheadCents,revenueCents:revenue,costCents:cost,minPercent:25},
        [option('REVIEW_PRICE','Submit price for human review'),option('REPRICE','Rework price below margin floor')])};
  }
  function quality({inspection,major,critical},order){
    const passed=major<=2&&critical===0;
    const lot='LT-12-B / R'+inspection;
    return {action:passed?'REVIEW_LOT':'REINSPECT',decision:passed?'REVIEW':'HOLD',
      summary:passed?'抽驗符合本例門檻，待人工核對檢驗紀錄。':'未通過抽驗。工廠須處理異常並提交新的複驗紀錄。',
      details:[line('來源報價',order.quoteId+' · '+order.quantity+' 件'),line('檢驗紀錄',lot+' · 抽驗 80 件'),
        line('重大不良',major+' 件 · 最多 2 件'),line('致命不良',critical+' 件 · 必須為 0')],
      draft:passed?'':'Please hold the LT-12 Rev B lot. Our 80-unit sample showed '+major+' major and '+critical+
        ' critical defects. Please share corrective actions and a new inspection report before dispatch.',
      draftFor:'給工廠的改善草稿',
      handoff:passed?{...order,lot,inspected:80}:null,
      packet:packet('quality','Hold if critical defects exceed zero or major defects exceed two. A passing sample still needs a person.',
        {lot,inspected:80,major,critical,maxMajor:2,maxCritical:0},
        [option('REVIEW_LOT','Request human shipment review'),option('REINSPECT','Request corrective work and reinspection')])};
  }
  function logistics({receivedA,makeup},lot){
    const ledger=receipts.create();
    const a={id:'GR-01',batch:'A',qty:receivedA},b={id:'GR-02',batch:'B',qty:500};
    const entries=[a,b,{...b}];
    if(makeup>0)entries.push({id:'GR-03',batch:'A',qty:makeup});
    const log=entries.map(entry=>({entry,result:ledger.receive(entry),received:ledger.snapshot().received}));
    const state=ledger.snapshot();
    const complete=!state.pending&&state.open===0&&state.received===lot.quantity;
    const action=state.pending?'ESCALATE':complete?'CLOSE':'FOLLOW_UP';
    const labels={posted:'入庫',retry:'重送略過',over:'超交暫停',conflict:'資料衝突'};
    return {action,decision:complete?'DONE':'HOLD',
      summary:state.pending?'補收超過未交數量，整筆暫停，不產生對外草稿。':
        complete?'已收齊 '+state.received+' 件。重送 GR-02 沒有重複入庫。':'累計 '+state.received+' 件，仍缺 '+state.open+' 件，需追蹤補交。',
      details:[line('放行依據',lot.lot+' · '+lot.quoteId),...log.map(l=>line(l.entry.id+' · '+l.entry.batch+' 批',
        l.entry.qty+' 件 · '+labels[l.result]+' · 累計 '+l.received))],
      draft:receipts.draft(state,'15:00'),draftFor:'給買家的收貨進度草稿',
      handoff:{sku:lot.sku,lot:lot.lot,quantity:lot.quantity,received:state.received,open:state.open,
        entries:state.entries,pending:!!state.pending,log},
      packet:packet('logistics','Count each receipt ID only once. Close only when complete, follow up shortages and escalate overages.',
        {sku:lot.sku,ordered:lot.quantity,planned:{A:700,B:500},entries},
        [option('CLOSE','Close a fully received simulation'),option('FOLLOW_UP','Request the outstanding balance')])};
  }
  const handlers={sales,sourcing,pricing,quality,logistics};
  function evaluate(index,input,handoff){
    const local=Object.fromEntries(fields[index].map(key=>[key,input[key]]));
    return handlers[order[index]](local,handoff);
  }
  return Object.freeze({order,names,fields,sample,validate,evaluate});
});
