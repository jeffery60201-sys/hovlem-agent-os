// SPDX-License-Identifier: MIT
// Browser and Node intentionally run the same scorer over the Workbench retriever.
(function (factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('../workbench/assist/retrieval.js'));
  else globalThis.LanternLab = Object.freeze(factory(globalThis.HovlemSearch));
})(function (retriever) {
  'use strict';
  function fixtures() {
    return {
      documents: [
        {id:'SPEC', title:'LT-12 Rev B · Sample sheet', text:
          'LT-12 Rev B 使用雙顆暖光 LED，樣品確認後才能排產。\nLT-12 Rev B 表面處理 (surface finish) 採用 Antique Brass 仿古黃銅色，搭配透明玻璃。'},
        {id:'RFQ', title:'LT-12 Rev B · Sourcing', text:
          'LT-12 Rev B 共 1,200 盞提燈，舊版報價需重新確認。\nLT-12 Rev B 交期變更須取得買家書面同意。'},
        {id:'PACK', title:'LT-12 Rev B · Packaging', text:
          'Each carton uses two molded paper inserts and a kraft divider for the glass panels.'}
      ],
      cases: [
        {q:'LT-12 B 版的 LED？', doc:'SPEC', needle:'雙顆暖光 LED'},
        {q:'LT-12 Rev B surface finish?', doc:'SPEC', needle:'Antique Brass'},
        {q:'LT-12 B 版交期變更？', doc:'RFQ', needle:'買家書面同意'},
        {q:'LT-12 Rev C surface finish?', doc:'', needle:''},
        {q:'What protects the glass in transit?', doc:'PACK', needle:'two molded paper inserts'},
        {q:'What is the warranty period?', doc:'', needle:''}
      ]
    };
  }

  function check(ok, msg) { if (!ok) throw new TypeError(msg); }
  function field(value, max, name) {
    check(typeof value === 'string' && value.trim() && value.length <= max, name + ' 請填 1–' + max + ' 字');
    return value.trim();
  }
  function validate(data) {
    check(Array.isArray(data?.documents) && data.documents.length >= 1 && data.documents.length <= 8, '文件限 1–8 份');
    check(Array.isArray(data.cases) && data.cases.length >= 1 && data.cases.length <= 24, '題目限 1–24 題');
    const ids = new Set();
    const documents = data.documents.map((d,i)=>{
      const id = field(d?.id, 24, '文件代號');
      check(/^[A-Z][A-Z0-9_-]*$/.test(id) && !ids.has(id), '文件代號需唯一，限英文大寫開頭、數字、底線或短橫線');
      ids.add(id);
      const title = field(d.title, 100, id + ' 標題');
      field(d.text, 4000, id + ' 內容');
      return {id, title, text:d.text}; // Preserve line numbers in citations.
    });
    const cases = data.cases.map((item,i)=>{
      const tag = '第 ' + (i+1) + ' 題';
      const q = field(item?.q, 500, tag + ' 問題');
      const doc = item.doc;
      check(doc === '' || ids.has(doc), tag + ' 預期文件不存在');
      if (doc === '') {
        check(item.needle === '', tag + ' 預期拒答時請清空答案片段');
        return {q,doc,needle:''};
      }
      const needle = field(item.needle, 240, tag + ' 預期片段');
      check(documents.find(d=>d.id===doc).text.split(/\r\n?|\n/).some(line=>line.includes(needle)),
        tag + ' 預期片段須出現在指定文件同一行，請檢查基準答案');
      return {q,doc,needle};
    });
    return {documents,cases};
  }
  function score(test, result) {
    const first = result.citations[0];
    if (result.warnings.length) return 'warning';
    if (test.doc === '') return result.mode === 'abstain' && !first ? 'pass' : 'falseAnswer';
    if (!first) return 'miss';
    if (first.id !== test.doc) return 'wrongSource';
    return first.excerpt.includes(test.needle) ? 'pass' : 'wrongText';
  }
  const labels = {
    pass:'符合基準', warning:'引擎警告', falseAnswer:'應拒答卻作答', miss:'未找到證據',
    wrongSource:'來源錯誤', wrongText:'片段不符', error:'執行錯誤'
  };

  async function evaluate(data, useOllama=false) {
    const dataset = validate(data);
    const started = performance.now();
    const rows = [];
    const counts = {};
    for (const item of dataset.cases) {
      const start = performance.now();
      let result, status;
      try {
        result = await retriever.answer({question:item.q, documents:dataset.documents, useOllama});
        status = score(item,result);
      } catch {
        result = {mode:'error',answer:'無法完成查詢，請檢查輸入與本機服務。',citations:[],warnings:[]};
        status = 'error';
      }
      counts[status] = (counts[status] || 0)+1;
      rows.push({...result, status, ms:performance.now()-start});
    }
    return {
      schema:'hovlem-eval/1', simulated:true, at:new Date().toISOString(),
      engine:useOllama ? 'BM25 + requested local reranker' : 'BM25 extractive',
      dataset, rows, counts, elapsedMs:performance.now()-started, apiCostUSD:0, reviews:[]
    };
  }
  function review(run, input) {
    check(Number.isInteger(input?.index) && input.index>=0 && input.index<run.rows.length,'請指定本次測試的一題');
    check(['accept','reject'].includes(input.decision),'請確認覆核結果');
    const note = field(input.note, 300, '覆核理由');
    const event = {index:input.index, decision:input.decision, note, at:new Date().toISOString()};
    return {...run, reviews:[...run.reviews,event]};
  }
  function estimate({input, output, inputRate, outputRate}) {
    for (const n of [input,output]) check(Number.isInteger(n) && n>=0 && n<=1e9,'Token 數請填 0–10⁹ 整數');
    for (const n of [inputRate,outputRate]) check(Number.isFinite(n) && n>=0 && n<=1e5, '費率請填 0–100,000');
    return (input*inputRate+output*outputRate)/1e6;
  }
  return {fixtures, validate, evaluate, review, score, labels, estimate};
});
