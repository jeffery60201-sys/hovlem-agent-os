// SPDX-License-Identifier: MIT
// One fictional order. Shared, read-only evidence for the CLI, MCP and static demo.
(function(root,build){
  'use strict';
  if(typeof module==='object' && module.exports) module.exports=build();
  else root.QuoteKnowledge=build();
})(globalThis,function(){
  'use strict';
  const policy=Object.freeze({sku:'LT-12',revision:'B',quantity:1200,leds:2,
    currency:'USD',terms:'FOB Yantian',transitDays:13});
  const documents=[
    ['SPEC-A','A','舊版商品規格','§1.2','spec','LT-12 A 版每盞 1 顆暖白 LED。此版已停用，舊報價僅供追溯。'],
    ['SPEC-B','B','現行商品規格','§1.3','spec','LT-12 B 版每盞 2 顆暖白 LED。A 版舊價不得直接沿用，須取得 B 版報價。'],
    ['ORDER-12','B','買家需求單','§2.1','quantity','LT-12 B 版需求量為 1,200 件。數量不同須先取得買家確認，不得自行超買。'],
    ['TERMS-07','B','比價基準','§3.1','terms','本次只比較 USD、FOB Yantian（鹽田港）報價。其他幣別或交貨條件須重新核對。'],
    ['MATH-02','B','報價覆核','§3.2','math','貨款總額為件數乘以單價，以整數美分核對。差 1 美分也要退回確認。'],
    ['LOG-13','B','到倉排程','§4.1','lead','模擬航線從出廠到買家倉庫預留 13 個日曆天。預計到倉天數為出廠天數加 13，超過買家期限須暫停。'],
    ['GATE-01','B','業務覆核','§5.1','review','所有檢查通過後仍需業務核對原件與交期。系統不得寄信、承諾價格或建立正式採購單。']
  ].map(([id,revision,title,section,topic,text])=>Object.freeze({id,revision,title,section,topic,text}));
  const evidence=id=>{const d=documents.find(v=>v.id===id);return d?{...d}:null;};
  const vocab={
    spec:/燈|規格|改款|版次|版本|舊價|沿用|暖白|\b(?:leds?|bulbs?|lights?|specs?|revision|old quote|reuse)\b/i,
    quantity:/數量|件數|幾件|多少件|超買|訂量|數目|\b(?:quantity|how many (?:pieces|units)|volume|order size)\b/i,
    terms:/交易條件|交貨條件|幣別|貨幣|美元|港口|鹽田|交貨條款|\b(?:fob|incoterms?|currency|yantian|port|usd)\b/i,
    math:/總價|單價|貨款|美分|差額|總額|金額|價差|\b(?:total|subtotal|amount|cents?|unit price)\b/i,
    lead:/哪天|幾天|天數|交期|出廠|到倉|運輸|物流|船期|排程|在途|緩衝|\b(?:lead time|arrival|warehouse|days?|transit|delivery time|shipping time|deadline)\b/i,
    review:/核准|覆核|審核|批准|放行|承諾|寄信|\b(?:approve|approval|review|send|sign.off)\b/i
  };
  function features(s){
    const out=new Map();
    const put=(w,n=1)=>out.set(w,(out.get(w)||0)+n);
    for(const [t,re] of Object.entries(vocab))if(re.test(s))put('#'+t,3);
    for(const [token] of s.toLowerCase().matchAll(/[a-z0-9]+|[\p{Script=Han}]+/gu)){
      if(/^\p{Script=Han}/u.test(token)){
        for(let i=1;i<token.length;i++)put(token.slice(i-1,i+1));
      }else if(token.length>1)put(token);
    }
    return out;
  }
  // A separate, bounded collection cannot mutate the quote policy or the MCP catalog.
  function createIndex({sku,passages}={}){
    if(typeof sku!=='string'||!/^[A-Z]{1,5}-\d{1,8}$/.test(sku)||!Array.isArray(passages)||
        !passages.length||passages.length>100)throw Error('Invalid indexed collection.');
    const labels=new Set();
    const documents=passages.map(entry=>{
      if(!entry||typeof entry!=='object'||Array.isArray(entry)||
          Object.keys(entry).sort().join(',')!=='id,revision,section,text,title,topic'||
          !['A','B'].includes(entry.revision)||typeof entry.topic!=='string'||!Object.hasOwn(vocab,entry.topic)||
          typeof entry.id!=='string'||!/^[A-Z0-9-]{1,32}$/.test(entry.id))throw Error('Invalid section metadata.');
      for(const [k,max] of [['title',120],['text',1200],['section',40]]){
        const f=entry[k];
        if(typeof f!=='string'||!f.trim()||f.length>max||/[\u0000-\u001f\u007f]/u.test(f))
          throw Error('Invalid section text.');
      }
      const label=entry.id+'|'+entry.revision+'|'+entry.section;
      if(labels.has(label))throw Error('Duplicate citation.');
      labels.add(label);
      return {...entry};
    });
    // Smoothed TF-IDF with bilingual topic features. Versions are filtered before ranking.
    const vectors=documents.map(d=>{
      const v=features(d.title+' '+d.text);
      v.set('#'+d.topic,5);
      return v;
    });
    const df=new Map();
    for(const v of vectors)for(const k of v.keys())df.set(k,(df.get(k)||0)+1);
    const weight=(k,n)=>(1+Math.log(n))*(1+Math.log((documents.length+1)/((df.get(k)||0)+1)));
    function cosine(a,b){
      let ab=0,aa=0,bb=0;
      for(const [k,n] of a){
        if(!df.has(k))continue;
        const x=weight(k,n);aa+=x*x;
        if(b.has(k))ab+=x*weight(k,b.get(k));
      }
      for(const [k,n] of b)bb+=weight(k,n)**2;
      return aa&&bb?ab/Math.sqrt(aa*bb):0;
    }
    function search({question,revision}={}){
      if(typeof question!=='string'||!question.trim()||question.length>300||!['A','B'].includes(revision)){
        throw Error('請指定 A 或 B 版，並輸入 1 至 300 字的問題。');
      }
      const no=answer=>({status:'NO_EVIDENCE',revision,citations:[],answer,requiresHumanReview:true});
      const q=question.normalize('NFKC').toLowerCase().replace(/[‐‑–—−]/g,'-').trim();
      // Keep quantities such as "with 2 LEDs" out of the part-number filter.
      const skuPattern=/\b(?:[a-z]{1,10}-\d+[a-z0-9-]*|[a-z]{1,5}\d+[a-z0-9-]*|[a-z]{1,2}\s+\d+[a-z0-9-]*)\b/g;
      const items=(q.match(skuPattern)||[]).filter(s=>!(/^(?:by|in|at|of|to|is|on|or|a)\s/.test(s)));
      const allowed=[sku.toLowerCase(),sku.toLowerCase().replace('-',''),sku.toLowerCase().replace('-',' ')];
      if(items.some(s=>!allowed.includes(s.replace(/\s+/g,' '))))return no('問題中的料號與選取的文件庫不符，請核對料號。');
      const withoutSKU=q.replace(skuPattern,' ');
      if(/\b[a-z]\s*(?:\/|&|、|與|和|或|vs\.?|and|or)\s*[a-z]\b/i.test(withoutSKU))
        return no('請分開查詢各版次。');
      const refs=[...withoutSKU.matchAll(/\b(?:rev(?:ision)?|version)(?:[. :_-]+|(?=[a-z]\b))([a-z0-9]+)\b|\b([a-z0-9]{1,3})\s*版(?!次|本)|(?:版次|版本)[\s:.-]*([a-z0-9]+)\b/g)];
      if(refs.some(m=>(m[1]||m[2]||m[3]).toUpperCase()!==revision))return no('問題與選取版次不同，請分版查詢。');
      if(/關稅|稅率|付款|支付|稅金|材質|認證|保固|市價|毛利|採購底價|運費|匯率|payment|tariff|dut(y|ies)|tax|warranty|discount|freight cost|exchange rate|material|certif/i.test(q)){
        return no('現有規範沒有這項依據，請向負責人取得文件。');
      }
      const query=features(withoutSKU);
      const topics=Object.keys(vocab).filter(t=>query.has('#'+t));
      // Revision words used solely to scope a different topic should not pull a spec.
      if(topics.length>1&&!/燈|規格|舊價|沿用|\b(?:leds?|lights?|specs?|old quote)\b/.test(q)) {
        const spec=topics.indexOf('spec');if(spec>=0)topics.splice(spec,1);
      }
      const citations=documents.map((d,i)=>({...d,score:Number(cosine(query,vectors[i]).toFixed(4))}))
        .filter(d=>d.revision===revision&&topics.includes(d.topic)&&d.score>0)
        .sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id));
      if(!citations.length||citations.length>3||new Set(citations.map(d=>d.topic)).size!==topics.length)
        return no('這個版次沒有足夠的相關條文。請縮小問題範圍或取得原始文件。');
      return {status:'FOUND',sku,revision,citations,answer:citations.map(d=>'['+d.id+' '+d.section+'] '+d.text).join('\n'),requiresHumanReview:true};
    }
    return Object.freeze({search});
  }
  const {search}=createIndex({sku:policy.sku,passages:documents});
  return Object.freeze({policy,evidence,search,createIndex});
});
