// SPDX-License-Identifier: MIT
// Optional browser acceptance run. Use Playwright and a locally installed Chrome/Chromium.
'use strict';
const {chromium} = require('playwright');
const {pathToFileURL} = require('node:url');
const path = require('node:path');
const fs = require('node:fs/promises');
const assert = require('node:assert/strict');
const cases = require('./cases.js');
const url=pathToFileURL(path.join(__dirname,'index.html')).href;

async function run(){
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||undefined,
    args:['--disable-background-networking']});
  try{
    const page=await browser.newPage({offline:true,viewport:{width:1260,height:860}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url());});
    await page.addInitScript(()=>{
      Object.defineProperty(navigator,'clipboard',{value:{
        writeText:async s=>{window.testCopy=s;}
      }});
    });
    page.setDefaultTimeout(4500);
    const el=id=>page.locator('#'+id);
    const click=id=>el(id).click();
    const txt=id=>el(id).textContent();
    const visible=id=>el(id).isVisible();
    async function save(){
      const [dl]=await Promise.all([page.waitForEvent('download'),click('export')]);
      return JSON.parse(await fs.readFile(await dl.path(),'utf8'));
    }
    async function apply(q,d){
      await el('qty').fill(String(q));
      await el('days').fill(String(d));
      await click('apply');
    }
    await page.goto(url);
    assert.equal(await page.locator('.photo img').evaluate(img=>img.naturalWidth>0),true);
    assert.equal(await visible('verdict'),false);
    await click('A');
    assert.match(await txt('feedback'),/再看/);
    assert.match(await txt('decision'),/B 廠/);
    assert.match(await txt('why'),/525\.00/);
    await click('copy');
    assert.equal(await page.evaluate(()=>window.testCopy),await txt('draft'));
    const first=await save();
    assert.equal(first.selected,'A');
    assert.equal(first.reference.choice,'B');
    assert.equal(first.reference.totalCents,292500);
    assert.deepEqual(first.recorded,cases[0].ai);
    assert.equal(first.buyerDraft,await txt('draft'));
    await click('lang');
    for(const [i,c] of cases.entries()){
      await el('scenario').selectOption(String(i));
      assert.equal(await visible('verdict'),false);
      assert.equal(await txt('email'),c.email);
      await click(c.ai.choice);
      assert.equal(await el(c.ai.choice).getAttribute('aria-pressed'),'true');
      assert.match(await txt('feedback'),/^Correct/);
      assert.match(await txt('auditStatus'),/three fields match/);
      const clean=await txt('draft');
      assert.ok(clean.length>10);
      await click('fault');
      assert.equal(await visible('note'),false);
      assert.equal(await txt('draft'),'');
      assert.equal(await el('export').isDisabled(),true);
      assert.match(await txt('diff'),i===0?/quantity \/ decision \/ total/:/fields — total$/);
      await click('fault');
      assert.equal(await txt('draft'),clean);
      assert.equal(await el('export').isEnabled(),true);
    }
    await click('again');
    assert.equal(await el('scenario').inputValue(),'0');
    await click('modify');
    assert.ok(await el('A').isDisabled());
    for(const [q,d] of [[0,45],[5001,45],[500,91],[11.5,45],['',42]]){
      await apply(q,d);
      assert.match(await txt('invalid'),/whole values/);
    }
    for(const [q,d,choice] of [[504,45,'A'],[3000,42,'B'],[3000,44,'A'],[1200,40,'HOLD']]){
      if(!await visible('params'))await click('modify');
      await apply(q,d);
      assert.equal(await el('scenario').inputValue(),'custom');
      assert.equal(await visible('verdict'),false);
      assert.equal(await txt('draft'),'');
      await click(choice);
      assert.match(await txt('feedback'),/^Correct/);
      assert.equal(await visible('fault'),false);
      assert.match(await txt('auditStatus'),/rules only/);
    }
    const custom=await save();
    assert.equal(custom.recorded,null);
    assert.equal(custom.caseId,null);
    assert.equal(custom.reference.totalCents,null);
    assert.equal(custom.reference.qty,1200);
    assert.equal(custom.reference.choice,'HOLD');
    await click('modify');
    await click('restore');
    assert.equal(await txt('email'),cases[0].email);
    await click('next');
    assert.equal(await txt('email'),cases[1].email);
    for(const width of [320,390,768,1260]){
      await page.setViewportSize({width,height:844});
      for(const lang of ['zh','en']){
        await page.goto(url+'?lang='+lang+'&case=7');
        assert.equal(await txt('email'),cases[6].email);
        assert.equal(await page.locator('html').getAttribute('lang'),lang==='en'?'en':'zh-Hant-TW');
        for(const action of ['initial','A','fault','modify']){
          if(action!=='initial')await click(action);
          const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
          assert.ok(overflow<=0,[width,lang,action,overflow].join(' '));
        }
      }
    }
    assert.deepEqual(errors,[]);
    console.log('PASS',browser.version(),'12 replays and faults, 2 exports, edits, draft copy stub, 4 widths in 2 languages, no HTTP requests');
  } finally { await browser.close(); }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
