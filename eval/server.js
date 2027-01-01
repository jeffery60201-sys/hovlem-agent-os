// SPDX-License-Identifier: MIT
// Loopback-only evaluation API. No identity claims or shared production data.
'use strict';
const http = require('node:http');
const path = require('node:path');
const fs = require('node:fs');
const {randomUUID} = require('node:crypto');
const {DatabaseSync} = require('node:sqlite');
const lab = require('./lab');

const assets = new Map([
  ['/eval/local', 'index.html'], ['/eval/style.css','style.css'],
  ['/eval/app.js','app.js'], ['/eval/lab.js','lab.js'],
  ['/workbench/assist/retrieval.js','../workbench/assist/retrieval.js']
]);
const bad = (status,message)=>{throw Object.assign(new Error(message),{status});};
function json(res, body, status=200) {
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});
  res.end(JSON.stringify(body));
}
async function read(req) {
  if (req.headers['content-type']?.split(';')[0]!=='application/json') bad(415,'請使用 JSON');
  const limit = 256*1024;
  if (Number(req.headers['content-length']) > limit) bad(413,'超過 256 KiB');
  let n=0;
  const pieces=[];
  for await (const chunk of req) {
    if ((n+=chunk.length)>limit) bad(413,'超過 256 KiB');
    pieces.push(chunk);
  }
  let data;
  try {data=JSON.parse(Buffer.concat(pieces).toString('utf8'));} catch {bad(400,'JSON 格式錯誤');}
  if (!data || typeof data!=='object' || Array.isArray(data)) bad(400,'需要物件');
  return data;
}
async function start({port=0, dbPath=':memory:', allowModel=false}={}) {
  const db=new DatabaseSync(dbPath);
  db.exec(`CREATE TABLE IF NOT EXISTS lab_runs (id TEXT PRIMARY KEY, report TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS lab_events (seq INTEGER PRIMARY KEY, run_id TEXT REFERENCES lab_runs(id), event TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS lab_events_by_run ON lab_events (run_id,seq);`);
  const save=db.prepare('INSERT INTO lab_runs VALUES (?,?)');
  const append=db.prepare('INSERT INTO lab_events(run_id,event) VALUES (?,?)');
  const get=db.prepare('SELECT report FROM lab_runs WHERE id=?');
  const events=db.prepare('SELECT event FROM lab_events WHERE run_id=? ORDER BY seq');
  let busy=false;
  async function handle(req,res) {
    const host='127.0.0.1:'+server.address().port;
    if (req.headers.host!==host) bad(403,'請使用本機網址');
    if (req.method==='GET' && assets.has(req.url)) {
      const file=assets.get(req.url);
      const type=file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html';
      res.writeHead(200,{'Content-Type':type+'; charset=utf-8'});
      res.end(fs.readFileSync(path.join(__dirname,file)));
      return;
    }
    if (req.method!=='POST' || !['/api/eval','/api/review','/api/report','/api/config'].includes(req.url)) bad(404,'沒有此功能');
    if (req.headers['x-hovlem']!=='evaluation' ||
      (req.headers.origin && req.headers.origin!=='http://'+host) ||
      (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site']!=='same-origin')) bad(403,'僅接受本機操作');
    const data=await read(req);
    if (req.url==='/api/config') return json(res,{allowModel, persistent:dbPath!==':memory:'});
    if (req.url==='/api/eval') {
      if (busy) bad(429,'上一輪評測尚未完成');
      if (data.model===true && !allowModel) bad(400,'未開啟本機模型');
      if (data.model===true && data.dataset?.cases?.length>8) bad(400,'本機模型每輪最多 8 題');
      busy=true;
      try {
        const report=await lab.evaluate(data.dataset, data.model===true);
        report.id=randomUUID();
        save.run(report.id,JSON.stringify(report));
        return json(res,report);
      } finally { busy=false; }
    }
    const row=typeof data.id==='string' && get.get(data.id);
    if (!row) bad(404,'查無此評測');
    const report=JSON.parse(row.report);
    report.reviews=events.all(data.id).map(r=>JSON.parse(r.event));
    if (req.url==='/api/report') return json(res,report);
    if (report.reviews.length>=200) bad(409,'本輪已記錄 200 次覆核，請匯出後另開測試');
    const updated=lab.review(report,data);
    append.run(data.id,JSON.stringify(updated.reviews.at(-1)));
    return json(res,updated);
  }
  const server=http.createServer({requestTimeout:30000,headersTimeout:15000},(req,res)=>{
    res.setHeader('Cache-Control','no-store');
    res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'");
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    handle(req,res).catch(error=>{
      if (res.headersSent) return res.destroy();
      const code=error.status || (error instanceof TypeError?400:500);
      return json(res,{error:code===500?'評測服務發生錯誤。':error.message},code);
    });
  });
  try { await new Promise((resolve,reject)=>{
    server.once('error',reject);
    server.listen(port,'127.0.0.1',resolve);
  }); } catch (err) {db.close(); throw err;}
  return {url:'http://127.0.0.1:'+server.address().port, async close(){
    await new Promise(resolve=>server.close(resolve));
    db.close();
  }};
}
if (require.main===module) {
  const allowModel=process.argv.includes('--local-model') && !!process.env.HOVLEM_OLLAMA_MODEL;
  start({allowModel, dbPath:process.env.HOVLEM_EVAL_DB || ':memory:'}).then(service=>{
    console.log('Open '+service.url+'/eval/local');
    for (const signal of ['SIGINT','SIGTERM']) process.once(signal,()=>service.close().then(()=>process.exit(0)));
  }).catch(e=>{console.error('Cannot start evaluator:',e.code || e.message); process.exitCode=1;});
}
module.exports={start};
