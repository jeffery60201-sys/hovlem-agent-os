// SPDX-License-Identifier: MIT
// Local, single-process demo. No cloud account or tunnel required.
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { createStore } = require('./core');
const assist = require('./assist');
const { extract } = require('./ocr');

const assets = new Map([
  ['/', ['public/index.html', 'text/html; charset=utf-8']],
  ['/style.css', ['public/style.css', 'text/css']],
  ['/app.js', ['public/app.js', 'text/javascript; charset=utf-8']],
  ['/sample-po.pdf', ['ocr/sample-po.pdf', 'application/pdf']],
  ['/sample-po.png', ['ocr/sample-po.png', 'image/png']],
  ['/sample-po.txt', ['ocr/sample-po.txt', 'text/plain; charset=utf-8']]
]);

function fail(status, message) {
  throw Object.assign(new Error(message), {status});
}
function json(res, obj, status = 200) {
  res.writeHead(status, {'Content-Type':'application/json; charset=utf-8'});
  res.end(JSON.stringify(obj));
}
function session(req) {
  const found = /(?:^|;\s*)hovlem_session=([^;]+)/.exec(req.headers.cookie || '');
  return found ? found[1] : '';
}
function setSession(res, token) {
  res.setHeader('Set-Cookie', 'hovlem_session=' + (token || '') +
    '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' + (token ? '28800' : '0'));
}
async function read(req, limit) {
  if (Number(req.headers['content-length']) > limit) fail(413, '檔案或資料超過上限');
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) fail(413, '檔案或資料超過上限');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function start({dbPath, port = 0} = {}) {
  if (!dbPath) {
    const folder = path.join(os.homedir(), '.hovlem-workbench');
    fs.mkdirSync(folder, {recursive:true, mode:0o700});
    dbPath = path.join(folder, 'workbench.sqlite');
  }
  const store = createStore(dbPath);
  await store.startERP();
  let ocrBusy = false;
  const logins = [];
  async function route(req,res) {
    const host = '127.0.0.1:' + server.address().port;
    if (req.headers.host !== host) fail(403, '請使用啟動時顯示的本機網址');
    const url = req.url;
    if (req.method === 'GET' && assets.has(url)) {
      const [filename,type] = assets.get(url);
      const data = await fs.promises.readFile(path.join(__dirname,filename));
      res.writeHead(200, {'Content-Type':type});
      res.end(data);
      return;
    }
    if(req.method!=='POST' || !url.startsWith('/api/')) fail(404,'找不到此項目');
    // Limit cookie-authenticated calls to our UI and explicit local API clients.
    if(req.headers['x-hovlem']!=='workbench' ||
      (req.headers.origin && req.headers.origin !== 'http://' + host) ||
      (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin')) fail(403,'請由本機工作台操作');
    const key = session(req);
    // A different tab may have replaced the shared cookie since the form was opened.
    if (req.headers['x-workspace-actor'] &&
        (await store.user(key)).id !== req.headers['x-workspace-actor']) {
      fail(401,'使用者已切換，請重新開啟工作台。');
    }
    if (url === '/api/extract') {
      await store.user(key);
      if(ocrBusy) fail(429,'已有文件處理中，請稍後再試');
      const name = req.headers['x-file-type'];
      if(!['txt','png','jpg','jpeg','pdf'].includes(name)) fail(400,'可使用 PDF、PNG、JPEG 或 TXT');
      ocrBusy=true;
      try {
        const bytes = await read(req, 5*1024*1024);
        const output=await extract(bytes,'input.'+name);
        return json(res,output);
      } catch(e) {
        if(e.status===413) throw e;
        fail(422,'無法辨識此文件。請確認格式、頁數和本機 OCR 工具，或改用純文字。');
      } finally { ocrBusy=false; }
    }
    if(req.headers['content-type']?.split(';')[0] !== 'application/json') fail(415,'請傳入 JSON');
    const bytes = await read(req,512*1024);
    let data;
    try { data=JSON.parse(bytes.toString('utf8')); } catch { fail(400,'JSON 格式不正確'); }
    if(!data || Array.isArray(data) || typeof data!=='object') fail(400,'需要物件');
    if(url === '/api/logout') {
      if(key) await store.logout(key);
      setSession(res,null);
      return json(res,{ok:true});
    }
    if(['/api/register','/api/login','/api/demo','/api/role'].includes(url)) {
      const now=Date.now();
      while(logins.length && logins[0]<now-60000) logins.shift();
      if(logins.length>=40) fail(429,'請稍後再試');
      logins.push(now);
      const auth={company:data.company,username:data.username,password:data.password};
      const result = url==='/api/demo' ? await store.demo() :
        url==='/api/role' ? await store.switchDemo(key,data.role) :
        url==='/api/login' ? await store.login(auth) : await store.register(auth);
      if(key && key!==result.token) await Promise.resolve().then(()=>store.logout(key)).catch(()=>{});
      setSession(res,result.token);
      return json(res,{user:result.user});
    }
    await store.user(key);
    if(url==='/api/state'){
      const state=await store.state(key);
      return json(res,{...state,
        documents:state.documents.map(({id,title})=>({id,title})),
        examples:assist.documents.map(({id,title})=>({id,title})),
        history:assist.history, sampleRequest:assist.sampleRequest,
        modelConfigured:!!process.env.HOVLEM_OLLAMA_MODEL});
    }
    if(url==='/api/users') await store.addUser(key,{username:data.username,password:data.password,role:data.role});
    else if(url==='/api/documents') await store.addDocument(key,{title:data.title,text:data.text});
    else if(url==='/api/orders') await store.createOrder(key,{poNumber:data.poNumber,items:data.items,
      ...(data.declaredTotal === undefined ? {} : {declaredTotal:data.declaredTotal}), currency:data.currency});
    else if(url==='/api/review') await store.review(key,data.id,data.decision,data.note);
    else if(url==='/api/sync') await store.sync(key,data.id);
    else if(url==='/api/answer') {
      const source=data.source;
      if(!['example','own'].includes(source)) fail(400,'請選資料來源');
      const docs=source==='example'?assist.documents:(await store.state(key)).documents;
      if(!docs.length) fail(400,'尚未加入 SOP');
      if(typeof data.question!=='string'|| !data.question.trim() || data.question.length>500) fail(400,'問題請填 1 至 500 字');
      return json(res,await assist.answer({question:data.question,documents:docs,useOllama:data.useOllama===true}));
    } else if(url==='/api/suggest') {
      if(data.source==='own' && !Array.isArray(data.history)) fail(400,'請提供自己的歷史報價');
      if(data.source!==undefined && !['own','example'].includes(data.source)) fail(400,'請確認歷史資料來源');
      const history=data.source==='example'?assist.history:(data.history??assist.history);
      if(!Array.isArray(history)||!history.length||history.length>200) fail(400,'請提供 1 至 200 筆歷史報價');
      return json(res,await assist.suggest({request:data.request,history,useOllama:data.useOllama===true}));
    } else fail(404,'找不到 API');
    return json(res,{ok:true});
  }
  const server=http.createServer({requestTimeout:30000,headersTimeout:15000},(req,res)=>{
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");
    route(req,res).catch(e=>{
      if(res.headersSent) return res.destroy();
      const status=Number.isInteger(e.status)&&e.status>=400&&e.status<500 ? e.status : 500;
      json(res,{error:status===500?'處理失敗，請檢查輸入與本機設定。':e.message},status);
    });
  });
  try {
    await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});
  } catch(e) {await store.close();throw e;}
  return {url:'http://127.0.0.1:'+server.address().port,
    async close(){await new Promise(resolve=>server.close(resolve));await store.close();}};
}

if(require.main===module){
  const port=Number(process.env.HOVLEM_PORT || 4179);
  start({port}).then(app=>{
    console.log('HOVLEM Workbench  '+app.url+'\nCtrl+C to stop.');
    if(process.argv.includes('--open') && process.platform==='win32'){
      require('node:child_process').spawn('rundll32.exe',['url.dll,FileProtocolHandler',app.url],
        {windowsHide:true,stdio:'ignore'}).on('error',()=>console.log('Open the URL above in your browser.'));
    }
    for(const signal of ['SIGTERM','SIGINT'])process.once(signal,()=>app.close().then(()=>process.exit(0)));
  }).catch(e=>{console.error('Cannot start workbench:',e.code || e.message);process.exitCode=1;});
}
module.exports={start};
