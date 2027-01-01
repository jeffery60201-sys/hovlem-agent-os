// SPDX-License-Identifier: MIT
// The static walkthrough only exposes deterministic retrieval. Model calls stay on the local server.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports=factory(require('./model.js').plan);
  else root.HovlemSearch=Object.freeze(factory(null));
})(globalThis,function (plan) {
'use strict';

const stop=new Set(('a an and for the before of to it how when what why where which can could does '+
  'must should is are do we my our in on if please tell me about with by from be need i this that '+
  'sop procedure work instruction document rev version number').split(' '));
const synonyms=[
  ['diameter',/直徑|孔徑|通孔|diameter|\bhole\b|\bbore\b/iu],
  ['thickness',/厚度|板厚|thickness/iu],
  ['tolerance',/公差|允收|tolerance/iu],
  ['duplicate',/重複|duplicate/iu],
  ['order',/訂單|採購單|purchase order|\bpo\b/iu],
  ['roughness',/粗糙|roughness/iu],
  ['material',/材質|材料|material/iu],
  ['finish',/表面處理|塗層|鍍層|coating|surface finish/iu],
  ['delivery',/交貨|交期|delivery|lead time/iu],
  ['price',/價格|單價|報價|price|pricing/iu]
];
const clean=s=>s.normalize('NFKC').toLowerCase().replace(/\s+/gu,' ').trim();
const parts=s=>Array.from(s.matchAll(/\b[a-z]{1,9}-\d+[a-z0-9-]*\b/g),m=>m[0]);
// Keep compact labels (RevB, Rev12, RevA2) without treating "review" as Rev IEW.
// Multi-letter revisions need a separator, e.g. "Rev AB".
const revisionPattern=/(?:\brev(?:ision)?(?:[. :]+|(?=(?:[a-z]?\d+|[a-z])\b))([a-z0-9]+)\b|\b([a-z0-9])\s*版|版次\s*([a-z0-9]+)\b)/g;
const revisions=s=>Array.from(s.matchAll(revisionPattern),m=>m[1]||m[2]||m[3]);

function tokenize(raw) {
  const value=clean(raw);
  const concepts=synonyms.filter(([,pattern])=>pattern.test(value)).map(([label])=>label);
  const terms=concepts.map(k=>'#'+k);
  const text=value.replace(/\b[a-z]{1,9}-\d+[a-z0-9-]*\b/g,' ')
    .replace(revisionPattern,' ')
    .replace(/請問|請查詢|請幫我|什麼|多少|是否|如何|哪些|怎麼|可以|規定|範圍|是多少|要求|有沒有|是|的|嗎|要|該|為|與|和/gu,' ');
  for(const match of text.matchAll(/[a-z0-9]+(?:[.-][a-z0-9]+)*|[\p{Script=Han}]+/gu)){
    const word=match[0];
    if(/^\p{Script=Han}/u.test(word)){
      for(let i=1;i<word.length;i++)terms.push(word.slice(i-1,i+1));
    } else if(word.length>1&&!stop.has(word)) terms.push(word);
  }
  return {terms,concepts};
}

// Preserve document-relative line and part offsets. An oversized line is
// divided into overlapping windows, with each excerpt taken verbatim.
function* passages(doc) {
  let lineNumber=1;
  for(const match of doc.text.matchAll(/[^\r\n]+|\r\n?|\n/g)){
    if(match[0][0]==='\r'||match[0][0]==='\n'){
      lineNumber++;
      continue;
    }
    const line=match[0].trim();
    for(let j=0;j<line.length;j+=360){
      const excerpt=line.slice(j,j+420);
      const section='L'+lineNumber+(j?' · '+(j+1):'');
      yield {id:doc.id,title:doc.title,section,excerpt};
      if(j+420>=line.length)break;
    }
  }
}

function retrieve(question,documents) {
  if(!Array.isArray(documents)||documents.length>250)throw new RangeError('Document limit');
  const q=clean(question);
  const ids=parts(q);
  const rev=revisions(q);
  const query=tokenize(q);
  const terms=[...new Set(query.terms)];
  if(!terms.length)return [];
  const pool=[];
  const frequencies=new Map();
  let total=0,chars=0,scanned=0;
  for(const d of documents){
    if(d?.active===false || d?.current===false || d?.archived===true ||
       /^(archived|retired|superseded|draft|obsolete|草稿|作廢|已作廢)$/i.test(d?.status))continue;
    if(typeof d?.text!=='string'||typeof d.title!=='string'||!d.title.trim()||
        !['string','number'].includes(typeof d.id)||!String(d.id).trim())continue;
    chars+=d.text.length;
    if(chars>2000000 || d.title.length>300 || String(d.id).length>200)throw new RangeError('Document limit');
    const title=clean(d.title);
    for(const item of passages(d)){
      if(++scanned>12000)throw new RangeError('Passage limit');
      const body=clean(item.excerpt);
      const qualifiers=title+' '+body;
      const foundParts=parts(qualifiers), foundRev=revisions(qualifiers);
      if(ids.some(k=>!foundParts.includes(k)) ||
          rev.some(k=>!foundRev.includes(k)||foundRev.some(x=>x!==k)))continue;
      const {terms:words,concepts}=tokenize(body);
      // The document title can identify a part. The passage itself must
      // contain evidence for every recognized subject of the question.
      if(query.concepts.some(k=>!concepts.includes(k)))continue;
      const counts=new Map();
      for(const word of words)counts.set(word,(counts.get(word)||0)+1);
      const hits=terms.filter(t=>counts.has(t));
      if(!hits.length || hits.length/terms.length<0.4)continue;
      for(const t of hits)frequencies.set(t,(frequencies.get(t)||0)+1);
      total+=words.length;
      pool.push({item,hits,counts,size:words.length,revisions:foundRev});
      if(pool.length>6000)throw new RangeError('Passage limit');
    }
  }
  if(!pool.length)return [];
  if(!rev.length && ids.length && new Set(pool.flatMap(p=>p.revisions)).size>1)return [];
  // BM25 with a fixed k1 of 1.2 and a length normalization factor of 0.75.
  const n=pool.length,mean=total/n;
  for(const p of pool) {
    const norm=1.2*(0.25+0.75*p.size/mean);
    p.score=p.hits.reduce((sum,t)=>{
      const df=frequencies.get(t), tf=p.counts.get(t);
      return sum+Math.log(1+(n-df+0.5)/(df+0.5))*(tf*2.2)/(tf+norm);
    },0);
  }
  pool.sort((a,b)=>b.score-a.score);
  return pool.filter(p=>p.score>=pool[0].score*0.55).slice(0,3).map(p=>p.item);
}

async function answer({question,documents,useOllama=false}={}) {
  const warnings=[];
  const none=()=>({answer:'找不到足夠依據。請核對料號、版次與文件內容，再交由文件負責人確認。',citations:[],mode:'abstain',warnings});
  if(typeof question!=='string'||!question.trim()||question.length>600)return none();
  let citations;
  try{citations=retrieve(question,documents);}
  catch(e){
    if(!(e instanceof RangeError)) throw e;
    warnings.push('文件庫超過本機範例的查詢上限，請先縮小範圍。');
    return none();
  }
  if(!citations.length)return none();
  let mode='extractive';
  if(useOllama===true && plan){
    const records=citations.map((c,i)=>({key:'S'+(i+1),passage:c.excerpt}));
    try{
      const order=await plan(
        'Construct an answer by selecting only passages that answer the question. Return their keys in reading order. Use an empty list if none is sufficient.',
        {question,records},records.map(x=>x.key));
      if(!order.length)return none();
      citations=order.map(k=>citations[Number(k.slice(1))-1]);
      mode='ollama';
    }catch{
      warnings.push('本機模型未啟用、逾時或來源驗證失敗，改列本機檢索摘錄。');
    }
  }
  const text=citations.map((c,i)=>'['+(i+1)+'] '+c.excerpt).join('\n');
  return {answer:text,citations,mode,warnings};
}
return {answer};
});
