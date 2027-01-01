// SPDX-License-Identifier: MIT
(function(root,make){
  'use strict';
  if(typeof module==='object'&&module.exports)module.exports=make(require('./knowledge.js'));
  else root.QuoteLab=make(root.QuoteKnowledge);
})(globalThis,function(kb){
  'use strict';
  const sample=['SUPPLIER QUOTE','Quote: Q-1042','SKU: LT-12','Revision: B','LEDs: 2',
    'Quantity: 1200','Unit: USD 5.40','Total: USD 6480.00','Terms: FOB Yantian','Lead: 35 days'].join('\n');
  function cents(s){
    const [whole,decimal]=s.split('.');
    return Number(whole.replaceAll(',',''))*100+Number(decimal);
  }
  const schema=[
    ['id','Quote',/^[A-Z][A-Z0-9-]{1,29}$/i,v=>v.toUpperCase()],
    ['sku','SKU',/^[a-z0-9]+-[a-z0-9]+$/i,v=>v.toUpperCase()],
    ['revision','Revision',/^[A-Z]$/i,v=>v.toUpperCase()],
    ['leds','LEDs',/^[1-9]\d?$/,Number],
    ['quantity','Quantity',/^(?:[1-9]\d{0,5}|[1-9]\d{0,2},\d{3})$/,v=>Number(v.replaceAll(',',''))],
    ['unitCents','Unit',/^USD (?:0|[1-9]\d{0,5})\.\d{2}$/i,v=>cents(v.slice(4))],
    ['totalCents','Total',/^USD (?:0|[1-9]\d{0,11}|[1-9]\d{0,2}(?:,\d{3}){1,3})\.\d{2}$/i,v=>cents(v.slice(4))],
    ['terms','Terms',/^[a-z]{3} [a-z][a-z ]{1,40}$/i,v=>v.toLowerCase()==='fob yantian'?'FOB Yantian':v],
    ['leadDays','Lead',/^[1-9]\d{0,2} days?$/i,v=>Number(v.split(' ')[0])]
  ];
  function parse(text){
    if(typeof text!=='string'||!text.trim()||text.length>8192)throw Error('請提供 1 至 8,192 字的報價文字。');
    const lines=text.replace(/^\uFEFF/,'').split(/\r\n?|\n|\f/);
    if(lines.length>100)throw Error('報價需為 100 行以內的單品文件。');
    const quote={},fields={},errors=[],seen=new Set();
    let headers=0;
    lines.forEach((raw,i)=>{
      const line=raw.trim().replace(/[ \t]+/g,' ');
      if(!line)return;
      if(/^SUPPLIER QUOTE$/i.test(line)){headers++;return;}
      const parts=/^([a-z]+)\s*:\s*(.+)$/i.exec(line);
      const field=parts&&schema.find(x=>x[1].toLowerCase()===parts[1].toLowerCase());
      if(!field){errors.push('第 '+(i+1)+' 行無法辨識，請核對原件。');return;}
      const [key,label,re,convert]=field;
      if(seen.has(key)){
        delete quote[key];delete fields[key];
        errors.push(label+' 重複出現，不能自行選定數值。');return;
      }
      seen.add(key);
      if(!re.test(parts[2])||convert(parts[2])===0){
        errors.push(label+' 格式或數值不符，請核對原件。');return;
      }
      quote[key]=convert(parts[2]);
      fields[key]={line:i+1,label,raw};
    });
    if(headers!==1)errors.push('應為單張 SUPPLIER QUOTE。');
    for(const [key,label] of schema)if(!seen.has(key))errors.push('缺少 '+label+'。');
    return {quote,fields,errors};
  }
  function review({text,warehouseDays}={}){
    if(!Number.isInteger(warehouseDays)||warehouseDays<1||warehouseDays>365)
      throw Error('到倉期限必須是 1 至 365 的整數。');
    const {quote:q,fields,errors}=parse(text), p=kb.policy, checks=[];
    const check=(id,label,pass,detail,source)=>checks.push({id,label,pass,detail,source});
    check('format','欄位與幣別',!errors.length,errors.length?errors.slice(0,4).join(' '):'九個欄位齊全，單價和總額均以 USD 填列。','TERMS-07');
    const spec=q.sku===p.sku&&q.revision===p.revision&&q.leds===p.leds;
    check('revision','料號與版次',spec,spec?'LT-12 B 版，每盞 2 顆 LED。':'只接受 LT-12 B 版、每盞 2 顆 LED。請取得新版報價。','SPEC-B');
    check('quantity','採購數量',q.quantity===p.quantity,q.quantity===p.quantity?'1,200 件，與買家需求一致。':'需求量為 1,200 件，請確認數量。','ORDER-12');
    check('terms','比價條件',q.terms===p.terms,q.terms===p.terms?p.terms+'，與比價基準一致。':'交貨條件須為 FOB Yantian。','TERMS-07');
    const computedTotalCents=q.quantity&&q.unitCents?q.quantity*q.unitCents:null;
    const differenceCents=computedTotalCents!==null&&q.totalCents?q.totalCents-computedTotalCents:null;
    check('amount','單價與總額',differenceCents===0,differenceCents===null?'金額或數量不完整，無法計算。':
      differenceCents===0?'數量乘單價與報價總額一致。':'報價總額比試算'+(differenceCents>0?'多':'少')+Math.abs(differenceCents)+' 美分，請工廠確認。','MATH-02');
    const arrivalDays=q.leadDays?q.leadDays+p.transitDays:null;
    const bufferDays=arrivalDays===null?null:warehouseDays-arrivalDays;
    const latestLeadDays=warehouseDays>=p.transitDays+1?warehouseDays-p.transitDays:null;
    const timing=bufferDays===null?'請先確認出廠天數。':bufferDays<0?'預計晚 '+(-bufferDays)+' 天。'+
      (latestLeadDays?'需確認能否在第 '+latestLeadDays+' 天前或當天出廠。':'期限不足以涵蓋運輸，請另議交期。'):
      bufferDays===0?'剛好趕上，沒有緩衝。':'預留 '+bufferDays+' 天緩衝。';
    check('timing','到倉期限',bufferDays!==null&&bufferDays>=0,timing,'LOG-13');
    const issues=checks.filter(x=>!x.pass).map(x=>x.detail);
    const status=issues.length?'HOLD':'REVIEW';
    const citations=[...new Set([...checks.map(x=>x.source),'GATE-01'])].map(kb.evidence);
    const draft=issues.length===1&&!checks.at(-1).pass&&latestLeadDays?
      'Could you confirm whether the 1,200 LT-12 Rev B units can leave the factory within '+latestLeadDays+
      ' days? We need to allow '+p.transitDays+' days for transit. Please flag any impact on pricing.':
      status==='REVIEW'?'Could you reconfirm the production lead time and quote validity for the 1,200 LT-12 Rev B units before we proceed with our internal review?':'';
    return {status,quote:q,fields,errors,checks,issues,computedTotalCents,differenceCents,
      warehouseDays,transitDays:p.transitDays,arrivalDays,bufferDays,latestLeadDays,
      draft,citations,requiresHumanReview:true};
  }
  return Object.freeze({sample,review,search:kb.search});
});
