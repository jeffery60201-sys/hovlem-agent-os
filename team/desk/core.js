// SPDX-License-Identifier: MIT
// Single-SKU exercise. Packing documents never stand in for receiving evidence.
(function(root,build){
  'use strict';
  if(typeof module==='object'&&module.exports)module.exports=build(
    require('../engine.js'),require('../../quote-lab/knowledge.js'));
  else root.TradeDesk=build(root.TradeTeam,root.QuoteKnowledge);
})(globalThis,function(team,knowledge){
  'use strict';
  const copy=o=>JSON.parse(JSON.stringify(o));
  const policy=knowledge.policy;
  const idOK=s=>typeof s==='string'&&/^[A-Za-z0-9][A-Za-z0-9._-]{0,66}$/.test(s);
  const int=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
  function sample(n=201){
    if(!int(n,1,99999))throw Error('Invalid sample number');
    const line={po:'PO-'+n,sku:'LT-12',revision:'B'};
    const deal={...line,quantity:1200,unitCents:875,currency:'USD',terms:'FOB Yantian'};
    return [
      {type:'PO',id:line.po,...deal},{type:'PI',id:'PI-'+n,...deal},
      {type:'PL',id:'PL-A-'+n,...line,batch:'A',quantity:700},
      {type:'PL',id:'PL-B-'+n,...line,batch:'B',quantity:500}
    ];
  }
  function documentRow(row){
    if(!row||!['PO','PI','PL'].includes(row.type))throw Error('Unsupported document');
    const common=['type','id','po','sku','revision','quantity'];
    const keys=common.concat(row.type==='PL'?['batch']:['unitCents','currency','terms']);
    if(!keys.every(k=>Object.hasOwn(row,k))||Object.keys(row).length!==keys.length||
       ![row.id,row.po,row.sku,row.revision].every(idOK)||!int(row.quantity,1,10000000)||
       !row.id.startsWith(row.type+'-')||!row.po.startsWith('PO-')||![row.id,row.po].every(v=>idOK(v.slice(3)))||
       (row.type==='PO'&&row.id!==row.po))throw Error('Invalid document fields');
    if(row.type==='PL'){
      if(!['A','B'].includes(row.batch))throw Error('Invalid batch');
    }else if(!int(row.unitCents,1,100000)||typeof row.currency!=='string'||!/^[A-Z]{3}$/.test(row.currency)||
      typeof row.terms!=='string'||!/^[-A-Za-z0-9 .,()]{1,64}$/.test(row.terms))throw Error('Invalid quotation terms');
    return Object.fromEntries(keys.map(k=>[k,row[k]]));
  }
  function assess(input){
    if(!Array.isArray(input)||!input.length||input.length>64)throw Error('Expected 1–64 document rows');
    const docs=input.map(documentRow),ids=new Set(),issues=[];
    const add=(code,ref,message)=>issues.push({code,ref,message});
    for(const row of docs){
      const id=row.id.toUpperCase();
      if(ids.has(id))throw Error('Duplicate document ID');
      ids.add(id);
    }
    const one=(type,batch)=>{
      const found=docs.filter(d=>d.type===type&&(!batch||d.batch===batch));
      const label=type+(batch?' '+batch:'');
      if(found.length!==1)add('COUNT','DOC-01',label+' 需要一份，目前有 '+found.length+' 份。');
      return found.length===1?found[0]:null;
    };
    const po=one('PO'),pi=one('PI'),a=one('PL','A'),b=one('PL','B');
    for(const d of docs){
      if(po&&d.po!==po.id)add('PO_LINK','DOC-01',d.id+' 指向 '+d.po+'，應為 '+po.id+'。');
      if(d.sku!==policy.sku||d.revision!==policy.revision)
        add('SPEC','SPEC-B',d.id+' 是 '+d.sku+' '+d.revision+' 版，本例需要 LT-12 B 版。');
      if(d.type==='PL'){
        const planned=d.batch==='A'?700:500;
        if(d.quantity!==planned)add('PACK','PACK-01',d.id+' 列出 '+d.quantity+' 件，'+d.batch+' 批應為 '+planned+' 件。');
      }else{
        if(d.quantity!==policy.quantity)add('QUANTITY','ORDER-12',d.id+' 數量與 1,200 件不符。');
        if(d.currency!==policy.currency||d.terms!==policy.terms)
          add('TERMS','TERMS-07',d.id+' 的幣別或交易條件不符。');
      }
    }
    if(po&&pi&&po.unitCents!==pi.unitCents)
      add('PRICE','PRICE-01','PO 與 PI 的單價相差 '+Math.abs(po.unitCents-pi.unitCents)+' 美分，請核對原件。');
    return {po:po?.id||docs[0].po,documents:docs,issues,ready:!issues.length,
      packed:a&&b?a.quantity+b.quantity:null,unitCents:po?.unitCents??null,
      amountCents:po&&po.currency==='USD'?po.quantity*po.unitCents:null};
  }
  const guidance={
    'DOC-01':'每個案件各需一張採購單 PO、一張形式發票 PI、兩張分批裝箱單 PL，且訂單編號一致。',
    'PACK-01':'本例預定 A 批 700 件、B 批 500 件。裝箱單只能證明申報裝箱數，入庫須另看實收紀錄。',
    'PRICE-01':'採購單與形式發票的美元單價須逐分相符，差一美分也要人工確認。',
    'QC-01':'本例抽驗 80 件，重大不良最多 2 件，致命不良需為 0 件。放行前必須人工確認。',
    'MARGIN-01':'模擬每件預留 US$0.70，毛利率至少 25%。比對前不四捨五入。'
  };
  function lookup(question){
    const q=String(question||'').trim().slice(0,160);
    if(!q)return [];
    const key=q.toUpperCase();
    if(Object.hasOwn(guidance,key))return [{id:key,text:guidance[key]}];
    const exact=knowledge.evidence(key);
    if(exact)return [{id:exact.id,text:exact.text}];
    // Scope the supplemental checklists as strictly as the shared LT-12 collection.
    const scope=q.normalize('NFKC').replace(/[‐‑–—−]/g,'-').replace(/\bLT[- ]?12\b/ig,' ');
    if(/\b[a-z]{1,12}[- ]?\d+[a-z0-9-]*\b/i.test(scope)||
       /\b[a-z]\s*(?:\/|&|、|與|和|或|vs\.?|and|or)\s*[a-z]\b/i.test(scope)||
       /\b(?:rev(?:ision)?|version)(?:[ .:_-]+|(?=[a-z]\b))(?!B\b)[a-z0-9]+\b|\b(?!B\b)[a-z0-9]{1,3}\s*版|(?:版次|版本)[ :.-]*(?!B\b)[a-z0-9]+\b/i.test(scope))return [];
    const hits=[];
    const add=(id,text)=>{if(text&&!hits.some(h=>h.id===id))hits.push({id,text});};
    for(const [id,match] of [['PACK-01',/裝箱|入庫|實收|批次|packing|receipt/i],
      ['DOC-01',/文件|單據|採購單|形式發票|\b(PO|PI|PL)\b/i],['PRICE-01',/價差|單價|美分|price/i],
      ['QC-01',/抽驗|驗貨|不良|品管|inspection/i],['MARGIN-01',/毛利|margin/i]]){
      if(match.test(q))add(id,guidance[id]);
    }
    const res=knowledge.search({question:q,revision:'B'});
    for(const c of res.citations||[])add(c.id,c.text);
    return hits;
  }
  // Sessions must be reopened when source documents change. No decisions are restored from JSON.
  async function open(input,{days=45,recording=null,advisor=null}={}){
    if(!int(days,1,365))throw Error('Invalid deadline');
    const check=assess(input);
    let workflow=null,phase='DOCUMENTS',revision=0,locked=false;
    const log=[];
    function snapshot(){
      const state=workflow?.snapshot()||null;
      if(state){
        // Report only observed fields. Engine defaults are not evidence of inspection or receipt.
        const input={warehouseDays:days,sellCents:check.unitCents};
        if(log.some(e=>e.action==='REPORT')){
          for(const k of ['inspection','major','critical'])input[k]=state.input[k];
        }
        if(log.some(e=>e.action==='RECEIPT'))input.receivedA=state.input.receivedA;
        if(log.some(e=>e.action==='MAKEUP'))input.makeup=state.input.makeup;
        state.input=input;
      }
      return copy({check,days,phase,revision,log,state});
    }
    const record=(action,payload={})=>{log.push({seq:++revision,action,phase,...payload});};
    if(check.ready){
      workflow=team.create({input:{...team.sample(),warehouseDays:days,sellCents:check.unitCents},recording,advisor});
      await advance();
    }
    record('CHECK');
    async function advance(){
      const s=await workflow.advance();
      const step=s.steps.find(t=>t.role===s.active);
      if(s.status==='COMPLETE')phase='CLOSED';
      else if(s.status==='REVIEW')phase=s.active==='pricing'?'PRICE':'QUALITY';
      else if(step?.source==='error'||step?.choice!==step?.expected)phase='DISAGREE';
      else if(s.active==='quality'&&!step.rejected)phase='REINSPECT';
      else if(s.active==='logistics'&&step?.handoff?.open&&!step.handoff.pending)phase='SHORT';
      else phase='HOLD';
    }
    async function act(action,version,values={}){
      if(locked||version!==revision)throw Error('Refresh this review');
      if(!workflow)throw Error('Correct the documents first');
      locked=true;
      try{
        const s=workflow.snapshot();
        let note={};
        if(action==='RETURN'&&['PRICE','QUALITY'].includes(phase)){
          workflow.reject(s.active,s.version,'退回核對原件');phase='RETURNED';
        }else if(action==='RETRY'&&phase==='RETURNED'){
          workflow.retry();await advance();
        }else if(action==='CONFIRM_PRICE'&&phase==='PRICE'){
          workflow.approve('pricing',s.version);phase='INSPECT';
        }else if(action==='REPORT'&&['INSPECT','REINSPECT'].includes(phase)){
          const {major,critical}=values;
          if(!int(major,0,80)||!int(critical,0,80)||major+critical>80)throw Error('Invalid sample counts');
          const inspection=phase==='INSPECT'?1:s.input.inspection+1;
          note={major,critical,inspection};
          workflow.patch(note);await advance();
        }else if(action==='RELEASE'&&phase==='QUALITY'){
          workflow.approve('quality',s.version);phase='RECEIVE';
        }else if(action==='RECEIPT'&&phase==='RECEIVE'){
          const {a,b}=values;
          if(!int(a,1,700)||b!==500)throw Error('A must be 1–700 and B exactly 500 for this exercise');
          note={a,b};workflow.patch({receivedA:a});await advance();
        }else if(action==='MAKEUP'&&phase==='SHORT'){
          const {quantity}=values;
          if(!int(quantity,1,s.steps[4].handoff.open))throw Error('Check the open balance');
          // GR-03 is the only additional receipt modeled. Never overwrite its quantity.
          if(quantity!==s.steps[4].handoff.open)throw Error('This example requires a single balancing receipt');
          note={quantity};workflow.patch({makeup:quantity});await advance();
        }else throw Error('Action does not match the current step');
        record(action,note);
        return snapshot();
      }finally{locked=false;}
    }
    return Object.freeze({snapshot,act});
  }
  return Object.freeze({assess,open,sample,lookup});
});
