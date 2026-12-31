// SPDX-License-Identifier: MIT
'use strict';
const {plan}=require('./model.js');

const fields={sku:'料號',revision:'版次',material:'材質',hole:'孔徑',tolerance:'公差',qty:'數量'};
const validLabel=v=>typeof v==='string'&&v.trim()&&v.length<=90&&
  !/[\x00-\x1f\x7f]/u.test(v)&&!['N/A','UNKNOWN','TBD','?','-','—','待確認'].includes(v.trim().toUpperCase());
function positive(v,max,digits) {
  if(!['number','string'].includes(typeof v))return null;
  const s=String(v).trim(),x=Number(s);
  return /^\d+(?:\.\d+)?$/.test(s)&&x>0&&x<=max&&(s.split('.')[1]||'').length<=digits ? x : null;
}
function normalize(input){
  const part={};
  for(const k of Object.keys(fields)){
    const v=input?.[k];
    part[k]=k==='qty'?positive(v,1000000,0):
      ['hole','tolerance'].includes(k)?positive(v,100000,6):
      validLabel(v)?v.trim().toUpperCase():null;
  }
  return part;
}

function medianCents(prices){
  const values=prices.map(x=>Math.round(x.price*100)).sort((a,b)=>a-b);
  const mid=Math.floor(values.length/2);
  return values.length%2 ? values[mid] : Math.round((values[mid-1]+values[mid])/2);
}
function estimate(request,history){
  const req=normalize(request);
  const gaps=Object.keys(fields).filter(k=>req[k]==null).map(k=>fields[k]);
  const result={mode:'rules',status:'missing',currency:'USD',unitPrice:null,total:null,
    matches:[],warnings:[],answer:'',basis:[]};
  if(request?.currency!=null && request.currency!=='USD')gaps.push('本例限 USD');
  if(gaps.length){result.answer='待確認 '+gaps.join('、')+'。補齊前暫不估價。';return result;}
  if(!Array.isArray(history)||history.length>5000){result.answer='請提供最多 5,000 筆歷史報價。';return result;}
  const ids=new Set(),repeated=new Set(),candidates=[];
  for(const raw of history) {
    const row=normalize(raw);
    if(row.sku!==req.sku)continue;
    const id=typeof raw.id==='number'?String(raw.id):raw.id;
    const price=positive(raw.price,100000,2);
    if(!validLabel(id)||price==null||Object.values(row).includes(null)||
        (raw.approved!==undefined&&raw.approved!==true)||
        (raw.currency!==undefined&&raw.currency!=='USD'))continue;
    const code=id.trim().toUpperCase();
    if(ids.has(code))repeated.add(code);
    ids.add(code);
    const changes=Object.keys(fields).filter(k=>row[k]!==req[k]);
    const differences=changes.map(k=>fields[k]+' '+row[k]+' → '+req[k]);
    candidates.push({...row,id:id.trim(),price,differences,comparable:changes.every(k=>k==='qty')});
  }
  if(repeated.size)result.warnings.push('重複的歷史單號已排除。');
  const filtered=candidates.filter(x=>!repeated.has(x.id.toUpperCase()));
  const exact=filtered.filter(x=>x.comparable);
  const same=exact.filter(x=>x.qty===req.qty);
  const below=exact.filter(x=>x.qty<req.qty).sort((a,b)=>b.qty-a.qty);
  const above=exact.filter(x=>x.qty>req.qty).sort((a,b)=>a.qty-b.qty);
  let cents=null,method='',basis=[];
  if(same.length){
    cents=medianCents(same);
    basis=same;
    method='同規格且同數量的 '+same.length+' 筆歷史單價中位數';
  }else if(below.length&&above.length){
    const lo=below[0].qty,hi=above[0].qty;
    const left=below.filter(x=>x.qty===lo),right=above.filter(x=>x.qty===hi);
    const a=medianCents(left),b=medianCents(right);
    cents=Math.round((a*(hi-req.qty)+b*(req.qty-lo))/(hi-lo));
    basis=[...left,...right];
    method='以 '+lo+' 件 US$'+(a/100).toFixed(2)+' 和 '+hi+' 件 US$'+(b/100).toFixed(2)+' 的同規格單價線性內插';
    result.warnings.push('數量位於歷史級距之間，實際階梯價須向工廠確認。');
  }
  result.basis=basis.map(x=>x.id);
  result.matches=filtered.sort((a,b)=>Number(b.comparable)-Number(a.comparable)||
    a.differences.length-b.differences.length||Math.abs(a.qty-req.qty)-Math.abs(b.qty-req.qty)).slice(0,8);
  if(cents===null){
    result.status='requote';
    result.answer=exact.length?'需求量超出同規格歷史數量範圍，請重新詢價。':
      filtered.length?'只有規格或版次不同的舊價。請核對差異，重新詢價。':'沒有同料號的可用歷史資料，請向工廠詢價。';
  }else{
    result.status='review';
    result.unitPrice=cents/100;
    result.total=cents*req.qty/100;
    result.answer=method+'。每件 US$'+result.unitPrice.toFixed(2)+'，'+req.qty+' 件合計 US$'+result.total.toFixed(2)+'。';
    result.warnings.push('僅供內部覆核，未計入運費、稅費與一次性成本，未核對效期或交期。');
  }
  return result;
}

async function suggest({request,history,useOllama=false}={}){
  const result=estimate(request,history);
  if(useOllama!==true||result.status==='missing')return result;
  const checks={
    terms:'請確認報價效期與交貨條件。',
    tier:'請確認需求量對應的價格級距和最低訂量。',
    lead:'請確認現行生產與運輸時間。',
    revision:'請確認最新規格版次與工廠使用的圖面一致。',
    inspection:'請確認孔徑與公差變動是否增加製程或檢驗費用。',
    material:'請確認材料等級及供應狀況。'
  };
  // Send a small feature summary only. No client names, notes or prices.
  const facts={status:result.status,quantity:normalize(request).qty,
    references:result.matches.map(r=>({qty:r.qty,changes:r.differences.map(d=>d.split(' ')[0])})),checks};
  try{
    const order=await plan('Select the most useful supplier clarification questions in priority order based on the differences. Choose only from checks.',
      facts,Object.keys(checks));
    if(!order.length)throw new Error('No review points');
    result.mode='ollama';
    result.answer+='\n本機模型建議優先追問：'+order.map(k=>checks[k]).join('');
  }catch{
    result.warnings.push('本機模型未啟用、逾時或回覆格式不符，僅列規則結果。');
  }
  return result;
}

module.exports={suggest};
