// SPDX-License-Identifier: MIT
// Fictional, local SOP lookup. No document upload or language model.
(function () {
  'use strict';
  const library = [
    {id:'QC-14', rev:'A', current:false, part:'P-20', topic:'孔徑', clause:'§2', text:'舊版 A 使用 Ø10.00 ±0.10 mm。不得用於 B 版。'},
    {id:'QC-14', rev:'B', current:true, part:'P-20', topic:'孔徑', clause:'§3.1', text:'B 版中心通孔標稱 Ø12.00 mm，公差 ±0.05 mm。超出 11.95 至 12.05 mm 時，保留原始量測值並提請品保複核。'},
    {id:'QC-14', rev:'B', current:true, part:'P-20', topic:'厚度', clause:'§3.2', text:'B 版厚度標稱 8.00 mm，公差 ±0.10 mm。缺少紀錄時先補測，不得沿用前件讀值。'},
    {id:'SO-02', rev:'C', current:true, part:'', topic:'重複訂單', clause:'§4.2', text:'同一買方、同一 PO 號與相同版次須先核對原紀錄。重複單不得再次建立。改版單交由業務覆核差異。'}
  ];
  const samples = ['P-20 B 版的孔徑公差是多少？','P-20 A 版孔徑還能使用嗎？','P-20 的表面粗糙度是多少？'];
  function search(input) {
    const q = String(input ?? '').normalize('NFKC').trim().toUpperCase();
    const missing = reason => ({status:'missing', title:'缺少可引用的依據', reason, action:'保留原問題，請文件負責人補充料號、現行圖面或對應作業規範。', rows:[]});
    if (!q || q.length > 160) return missing('請輸入 1 到 160 字的查詢。');
    const ids = [...q.matchAll(/P\s*-?\s*(\d+)\b/g)].map(m=>'P-'+m[1]);
    const revisions = [...q.matchAll(/(?:REV\.?\s*([A-Z])\b|([A-Z])\s*版|版(?:次)?\s*([A-Z])\b)/g)].map(m=>m[1]||m[2]||m[3]);
    const topics = [/孔徑|直徑|通孔|DIAMETER/,/厚度|板厚|THICKNESS/,/重複訂單|重複匯入|重複.{0,4}PO|PO.{0,5}重複|DUPLICATE/];
    const keys = ['孔徑','厚度','重複訂單'].filter((_,i)=>topics[i].test(q));
    if(keys.length!==1 || /粗糙|材質|鍍層|扭力|粗度|硬度/.test(q)) return missing('這份教學資料僅涵蓋孔徑、厚度和重複訂單。請一次查一個主題。');
    if(new Set(ids).size>1 || new Set(revisions).size>1) return missing('查詢內有多個料號或版次，請分開確認。');
    const topic=keys[0];
    if(topic!=='重複訂單' && ids.length===0) return missing('缺少料號。例如「P-20 B 版厚度」。');
    const refs=library.filter(d=>d.part===(ids[0]||'')&&d.topic===topic);
    if(!refs.length) return missing('資料庫沒有這個料號與主題的組合，不能套用相似料號。');
    const current=refs.filter(d=>d.current);
    const rows=refs.map(d=>[d.id+' '+d.clause, d.rev, d.topic, d.current?'現行':'已作廢']);
    if(current.length!==1) return missing('沒有唯一的現行條文。');
    const doc=current[0];
    if(revisions.length&&revisions[0]!==doc.rev) return {status:'hold',title:'指定版次並非現行版',reason:'目前有效文件為 '+doc.id+' Rev '+doc.rev+'。請先核對工單上的版本，不能直接套用另一版數值。',action:'交由工程確認適用版次，再用現行文件查詢。',rows};
    return {status:'review',title:doc.id+' · Rev '+doc.rev+' · '+doc.clause,reason:doc.text,action:'以上為條文原文。請核對工單與文件適用範圍，完成後由負責人判斷。',rows};
  }
  function get(i){return search(samples[i]);}
  const api=Object.freeze({search,get,samples:Object.freeze(samples)});
  if(typeof module!=='undefined' && module.exports) module.exports=api;
  else globalThis.KnowledgeCase=api;
})();
