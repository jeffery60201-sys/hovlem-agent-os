// SPDX-License-Identifier: MIT
// Opt-in network integration test for the production speech worker.
// Only synthetic prompts generated here are used. No microphone or local recording.
'use strict';
const {chromium} = require('playwright');
const {execFileSync} = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const os = require('node:os');

async function run(){
  const server = http.createServer((req,res)=>{
    const url = new URL(req.url,'http://localhost');
    const file = url.pathname.slice(1);
    if(!/^[a-zA-Z0-9-]+\.(?:js|html|css)$/.test(file)||!fs.existsSync(path.join(__dirname,file))){
      res.writeHead(404).end();return;
    }
    res.writeHead(200,{'Content-Type':file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':'text/html; charset=utf-8'});
    fs.createReadStream(path.join(__dirname,file)).pipe(res);
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'visit-speech-'));
  let browser;
  try{
    browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||undefined});
    const page=await browser.newPage();
    page.on('requestfailed',r=>console.log('Network failure',new URL(r.url()).hostname,r.failure()?.errorText));
    page.on('response',r=>{if(r.status()>=400)console.log('HTTP',r.status(),new URL(r.url()).hostname);});
    page.on('pageerror',e=>console.log('Page error',e.name));
    page.on('dialog',d=>d.accept());
    await page.goto('http://127.0.0.1:'+server.address().port+'/index.html?lang=en&tool=audio');
    const piper=process.argv.includes('--piper');
    const python=process.env.PYTHON||'python';
    const samples={};
    if(piper)execFileSync(python,['-B',path.join(__dirname,'fixture_voice.py'),dir],{stdio:'inherit'});
    for(const [lang,voice,script] of [
      ['en','en-us','The factory confirms shipment of five hundred lamps on January fifteenth. Please ask David to check the labels.'],
      ['zh','cmn','工厂确认一月十五号出货，一共五百件。请小王检查包装。']
    ]){
      const file=path.join(dir,lang+'.wav');
      if(!piper)execFileSync('espeak-ng',['-v',voice,'-s','138','-w',file,script]);
      await page.locator('#speechLang').selectOption(lang);
      await page.locator('#audioFile').setInputFiles(file);
      await page.locator('#asr').click();
      await page.waitForFunction(()=>!document.getElementById('asr').disabled,null,{timeout:320000});
      const transcript=await page.locator('#transcript').inputValue();
      const message=await page.locator('#audioStatus').innerText();
      console.log('BROWSER_SAMPLE '+JSON.stringify({lang,transcript,message,chrome:browser.version()}));
      samples[lang+'-clean']=transcript;
    }
    execFileSync(python,['-B',path.join(__dirname,'real_speech.py'),'--check-browser'],{
      input:JSON.stringify(samples),stdio:['pipe','inherit','inherit']
    });
  }finally{
    if(browser)await browser.close();
    server.close();
    for(const id of ['en','zh','mixed']){
      const file=path.join(dir,id+'.wav');
      if(fs.existsSync(file))fs.unlinkSync(file);
    }
    fs.rmdirSync(dir);
  }
}
if(require.main===module)run().catch(e=>{console.error(e);process.exitCode=1;});
