// SPDX-License-Identifier: MIT
// Browser integration, isolated routes and a fake microphone. No audio leaves this test.
// The CDN module is stubbed. These checks do not measure Whisper recognition accuracy.
'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const origin='http://localhost:37861';
const files=new Set(['index.html','model.js','engine.js','tools.js','history.js','vision.js',
  'speech.js','asr-worker.js','app.js','visit.css','tools.css',
  'pilot.css','commitment-ui.css','vendors.css','timing.css','proof-ui.css',
  'pilot.js','commitment-ui.js','vendors.js','timing.js','promises.js','inspection-lab.js','proof-ui.js']);
const cdn='https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.2/dist/transformers.min.js';
const fake=[
 'export const env={backends:{onnx:{wasm:{}}}};',
 'export async function pipeline(name,model,options){',
 'if(name!=="automatic-speech-recognition"||model!=="onnx-community/whisper-tiny"||options.device!=="wasm"||options.dtype!=="q8")throw Error();',
 'options.progress_callback({status:"progress",progress:70,file:"encoder.onnx"});',
 'return async (pcm,params)=>{',
 'if(!(pcm instanceof Float32Array)||pcm.length<4000||params.task!=="transcribe")throw Error();',
 'return {chunks:[{text:"Flickering LEDs"},{text:"Wrong barcode"}]};',
 '};}'
].join('\n');
function wav(silent){
  const n=22050,bytes=Buffer.alloc(44+n*2);
  bytes.write('RIFF',0);bytes.writeUInt32LE(36+n*2,4);bytes.write('WAVEfmt ',8);
  bytes.writeUInt32LE(16,16);bytes.writeUInt16LE(1,20);bytes.writeUInt16LE(1,22);
  bytes.writeUInt32LE(n,24);bytes.writeUInt32LE(n*2,28);
  bytes.writeUInt16LE(2,32);bytes.writeUInt16LE(16,34);
  bytes.write('data',36);bytes.writeUInt32LE(n*2,40);
  if(!silent)for(let i=0;i<n;i++)bytes.writeInt16LE((i%83-41)*100,44+i*2);
  return {name:'signal.wav',mimeType:'audio/wav',buffer:bytes};
}
async function run(){
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||undefined,
    args:['--disable-background-networking','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
  const issues=[];
  try{
    const context=await browser.newContext({viewport:{width:1220,height:890},permissions:['microphone']});
    let calls=0;
    await context.route('**/*',async route=>{
      const req=route.request(),url=new URL(req.url()),file=url.pathname.slice(1);
      if(req.method()==='GET' && url.origin===origin&&files.has(file))
        return route.fulfill({path:path.join(__dirname,file)});
      if(req.method()==='GET' && req.url()===cdn){
        calls++;
        return route.fulfill({contentType:'application/javascript',headers:{'Access-Control-Allow-Origin':'*'},body:fake});
      }
      issues.push(req.method()+' '+req.url().slice(0,110));await route.abort();
    });
    const p=await context.newPage();
    p.on('pageerror',e=>issues.push(e.message));
    p.on('dialog',d=>d.accept());
    p.setDefaultTimeout(5500);
    await p.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async s=>{window.clip=s;}}}));
    const go=query=>p.goto(origin+'/index.html'+query);
    const el=sel=>p.locator(sel), click=sel=>el(sel).click(), read=sel=>el(sel).textContent();
    const exit=()=>click('#tool-exit');
    const fill=(sel,text)=>el(sel).fill(text);
    const until=async (sel,re)=>el(sel).filter({hasText:re}).waitFor({state:'visible'});
    async function save(sel){
      const [dl]=await Promise.all([p.waitForEvent('download'),click(sel)]);
      return fs.readFile(await dl.path());
    }
    await go('?tool=photo');
    await until('#visionStatus',/2 處/);
    assert.equal(await el('#visionStatus').getAttribute('data-state'),'suspect');
    await click('#clean');await until('#visionStatus',/未發現/);
    await click('#retake');await until('#visionStatus',/重拍/);
    assert.ok(await el('#addPhoto').isDisabled());
    await click('#defect');
    const fixture=await p.evaluate(()=>{
      const pair=VisitVision.sample('defect');
      return [pair.reference,pair.sample].map(pixels=>{
        const c=document.createElement('canvas');
        c.width=384;c.height=256;c.getContext('2d').putImageData(new ImageData(pixels,384,256),0,0);
        return c.toDataURL().split(',')[1];
      });
    });
    const img=i=>({name:'image.png',mimeType:'image/png',buffer:Buffer.from(fixture[i],'base64')});
    await el('#refFile').setInputFiles(img(0));
    await p.waitForFunction(()=>document.querySelector('#reference').getContext('2d').getImageData(3,3,1,1).data[3]===255);
    await el('#shotFile').setInputFiles(img(1));
    await until('#visionStatus',/2 處/);
    await fill('#photoNote','刮傷待複驗');await click('#addPhoto');
    assert.equal(await el('.finding').count(),5);
    assert.match(await read('#item-F05'),/刮傷/);
    await click('#tool-week');
    await until('#briefText',/2026-12-27/);
    assert.match(await read('#overview'),/75%/);
    assert.match(await read('#overview'),/50%/);
    assert.match((await save('#downloadWeek')).toString(),/虛構範例/);
    await click('#copyWeek');
    assert.equal(await p.evaluate(()=>window.clip),await read('#briefText'));
    await click('#switchBook');
    assert.equal(await el('.supplierRow').count(),2);
    await fill('#periodEnd','2026-12-21');
    assert.equal(await el('.supplierRow').count(),1);
    await exit();
    assert.equal(calls,0);
    await go('?tool=audio');
    await click('#startRec');
    await until('#audioStatus',/錄音中/);
    await p.waitForTimeout(800);
    await click('#stopRec');await until('#audioStatus',/已就緒/);
    assert.match(await el('#player').getAttribute('src'),/^blob:/);
    assert.equal(calls,0);
    assert.ok((await save('#downloadAudio')).length>100);
    await el('#audioFile').setInputFiles(wav(true));await click('#asr');
    await until('#audioStatus',/未偵測/);
    assert.equal(calls,0);
    await el('#speechLang').selectOption('en');
    await el('#audioFile').setInputFiles(wav(false));await click('#asr');
    await until('#audioStatus',/已轉寫/);
    assert.equal(calls,1);
    assert.equal(await el('#transcript').inputValue(),'Flickering LEDs\nWrong barcode');
    assert.equal(await el('#addTranscript').isDisabled(),true);
    await el('#reviewAudio').check();
    await el('#transcript').fill('Flickering LEDs\nWrong barcode ');
    assert.equal(await el('#addTranscript').isDisabled(),true);
    await el('#reviewAudio').check();await click('#addTranscript');
    assert.equal(await el('.finding').count(),6);
    await click('#tool-audio');
    await el('#txtFile').setInputFiles({name:'example.txt',mimeType:'text/plain',buffer:Buffer.from('外箱破損')});
    await until('#audioStatus',/已載入/);await el('#reviewAudio').check();await click('#addTranscript');
    assert.equal(await el('.finding').count(),7);
    console.log('PASS photo, double upload, history demo, synthetic microphone, decoded WAV, mocked model and TXT');
    await click('#new');
    await fill('#site','DEMO-PRIVATE');
    await fill('#date','2026-12-27');await fill('#asOf','2027-01-02');
    await fill('#notes','外箱條碼無法掃描｜負責：包裝組｜期限：2026-12-30｜一般');
    await click('#run');await click('#item-F01 .toggle');
    await click('.editor .primary:visible');await click('#item-F01 .toggle');
    await fill('#proof','QA-RECORD');
    await fill('#closedOn','2027-01-03');await click('.editor .primary:visible');
    await until('.editor .error',/結案日/);
    await fill('#closedOn','2027-01-01');await click('.editor .primary:visible');
    await click('#tool-history');
    await fill('#supplier','S-07');await fill('#visitId','A-10');
    await click('#archiveVisit');
    assert.match(await read('#overview'),/100%/);
    assert.match(await read('#overview'),/0%/);
    const json=await save('#saveBook');
    const saved=JSON.parse(json);
    assert.equal(saved.snapshots.length,1);
    assert.equal(saved.snapshots[0].items[0].closedOn,'2027-01-01');
    assert.doesNotMatch(json.toString(),/DEMO-PRIVATE|包裝組|條碼|QA-RECORD|Demo A|data:image|blob:/);
    await click('#archiveVisit');
    assert.equal(JSON.parse(await save('#saveBook')).snapshots.length,1);
    await click('#switchBook');
    await until('#briefText',/S-07/);
    assert.doesNotMatch(await read('#briefText'),/Demo A|QA-RECORD|包裝組/);
    await go('?lang=en&tool=history');
    await click('#toggleBook');
    await el('#bookFile').setInputFiles({name:'archive.json',mimeType:'application/json',buffer:json});
    await until('#supplierRows',/S-07/);
    await click('#switchBook');await until('#briefText',/S-07/);
    assert.match(await read('#briefText'),/2026-12-27/);
    await exit();
    for(const lang of ['zh','en']){
      await go('?lang='+lang);
      for(const width of [320,390,768,1280]){
        await p.setViewportSize({width,height:800});
        for(const k of ['audio','photo','history','week']){
          await click('#tool-'+k);
          assert.ok(await el('#tools').evaluate(n=>n.scrollWidth<=n.clientWidth),[lang,width,k].join(' '));
          assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),[lang,width,k,'page'].join(' '));
          await exit();
        }
      }
    }
    assert.equal(calls,1);assert.deepEqual(issues,[]);
    console.log('PASS',browser.version(),'date gating, score, weekly export, restore, zh/en × 4 widths × 4 tools. No external requests sent.');
  }finally{await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
