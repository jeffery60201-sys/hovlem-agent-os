// SPDX-License-Identifier: MIT
'use strict';
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const fs=require('node:fs/promises');
const assert=require('node:assert/strict');
const url=pathToFileURL(path.resolve(__dirname,'index.html')).href;
async function run(){
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||undefined,
    args:['--disable-background-networking']});
  try{
    const p=await browser.newPage({offline:true,viewport:{width:1280,height:900}});
    const problems=[];
    p.on('pageerror',e=>problems.push(e.message));
    p.on('request',r=>{if(/^https?:/.test(r.url()))problems.push(r.url());});
    p.on('console',m=>{if(m.type()==='error')problems.push(m.text());});
    p.on('dialog',d=>d.accept());
    p.setDefaultTimeout(3900);
    await p.addInitScript(()=>{
      Object.defineProperty(navigator,'clipboard',{value:{writeText:async s=>{window.clip=s;}}});
    });
    const el=s=>p.locator(s);
    const click=s=>el(s).click();
    const read=s=>el(s).textContent();
    const count=async k=>Number(await read('[data-filter='+k+'] b'));
    const approve=()=>click('.editor .primary:visible');
    const select=n=>click('#item-F0'+n+' .toggle');
    async function save(sel){
      const [dl]=await Promise.all([p.waitForEvent('download'),click(sel)]);
      return fs.readFile(await dl.path());
    }
    await p.goto(url);
    assert.equal(await count('all'),4);
    assert.equal(await count('overdue'),1);
    assert.equal(await count('pending'),4);
    await click('[data-filter=overdue]');
    assert.equal(await el('.toggle').count(),1);
    await click('[data-filter=all]');
    await click('#report');
    assert.ok(await el('#copy').isDisabled());
    await click('#exit');
    await select(1);
    assert.equal(await el('#edit-category').inputValue(),'quality');
    await approve();
    assert.equal(await count('open'),1);
    assert.equal(await el('#edit-category').inputValue(),'packaging');
    await approve();
    await approve();
    assert.match(await read('.editor .error'),/改善期限/);
    assert.equal(await count('pending'),2);
    await el('#edit-due').fill('2027-01-04');
    await approve();
    assert.equal(await el('#edit-category').inputValue(),'delivery');
    await approve();
    assert.equal(await count('open'),4);
    await click('#report');
    assert.ok(await el('#copy').isEnabled());
    await click('#copy');
    const message=await p.evaluate(()=>window.clip);
    assert.match(message,/lighting function/);
    assert.match(message,/barcode/);
    assert.match(message,/first-piece/);
    assert.match(message,/missing materials/);
    assert.doesNotMatch(message,/LT-12|品管組|工廠/);
    const csv=await save('#csv'),txt=await save('#download');
    assert.equal(csv.toString().trim().split('\r\n').length,5);
    assert.match(txt.toString(),/訪廠報告/);
    await click('#exit');
    await select(1);
    await click('.editor .primary:visible');
    assert.match(await read('.editor .error'),/佐證/);
    await el('#proof').fill('QA-File-001');
    await click('.editor .primary:visible');
    assert.equal(await count('closed'),1);
    assert.equal(await count('overdue'),0);
    await click('#report');
    assert.doesNotMatch(await read('#draft'),/QA-File|F01/);
    await click('#exit');
    const json=await save('#save');
    assert.equal(JSON.parse(json).items[0].state,'closed');
    await el('#file').setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{}')});
    await el('#inputMsg:not(:empty)').waitFor();
    assert.equal(await count('closed'),1);
    await el('#file').setInputFiles({name:'saved.json',mimeType:'application/json',buffer:json});
    await el('#item-F01 .pending').waitFor();
    assert.equal(await count('pending'),4);
    await select(1);
    assert.match(await read('.editor'),/QA-File-001/);
    assert.equal(await el('#proof').inputValue(),'');
    await el('#notes').fill('Changed source');
    assert.ok(await el('#report').isDisabled());
    await click('#revert');
    assert.equal(await count('all'),4);
    await click('#new');
    await el('#site').fill('V-12');
    await el('#date').fill('2027-01-01');
    await el('#asOf').fill('2027-01-03');
    await el('#notes').fill('LED 不亮｜負責：QA｜期限：2027-01-03｜重大\n<img src=x onerror=alert(1)>');
    await click('#run');
    assert.equal(await count('all'),2);
    assert.equal(await el('#items img').count(),0);
    await select(2);
    await el('#proof').fill('Not a finding');
    await click('.editor .outline');
    await select(1);
    await approve();
    await click('#report');
    assert.doesNotMatch(await read('#draft'),/img|F02/);
    await click('#exit');
    await el('#asOf').fill('2027-01-04');
    assert.equal(await count('overdue'),1);
    await select(1);
    await el('#edit-owner').fill('New team');
    assert.equal(await count('pending'),1);
    await click('#report');
    assert.ok(await el('#copy').isDisabled());
    await click('#exit');
    await click('#lang');
    assert.equal(await count('all'),2);
    for(const lang of ['zh','en']){
      await p.goto(url+'?lang='+lang);
      assert.equal(await el('html').getAttribute('lang'),lang==='en'?'en':'zh-Hant-TW');
      assert.equal(await count('all'),4);
      await select(1);
      for(const width of [320,390,768,1280]){
        await p.setViewportSize({width,height:844});
        assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),lang+' '+width);
        await click('#report');
        assert.ok(await el('#out').evaluate(n=>n.scrollWidth<=n.clientWidth));
        await click('#exit');
      }
    }
    assert.deepEqual(problems,[]);
    console.log('PASS Chrome',browser.version(),'offline, reviews, evidence, import, CSV/JSON/TXT, email, clipboard stub, both locales at four widths.');
  } finally {await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
