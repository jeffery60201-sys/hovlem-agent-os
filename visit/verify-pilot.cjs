// SPDX-License-Identifier: MIT
// Runs against the real local page in a new, offline browser context.
'use strict';
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const assert=require('node:assert/strict');
const url=pathToFileURL(path.join(__dirname,'index.html')).href;
const cases=require('./promises.js').samples;

async function run(){
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||undefined});
  try{
    const p=await browser.newPage({offline:true});
    const problems=[];
    p.on('pageerror',e=>problems.push(e.message));
    p.on('request',r=>{if(/^https?:/.test(r.url()))problems.push('Remote request');});
    p.on('dialog',d=>d.accept());
    p.setDefaultTimeout(6000);
    const loc=s=>p.locator(s), click=s=>loc(s).click(), close=()=>click('#p0close');
    await p.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async t=>{window.copied=t;}}}));
    const fits=async label=>{
      const overflow=await p.evaluate(()=>['html','#p0box'].map(s=>document.querySelector(s)).filter(Boolean)
        .filter(x=>x.scrollWidth>x.clientWidth+1).map(x=>[x.id,x.scrollWidth,x.clientWidth]));
      assert.deepEqual(overflow,[],label);
    };
    for(const lang of ['zh','en']){
      await p.goto(url+'?lang='+lang+'&tool=promise');
      for(let i=0;i<cases.length;i++){
        await loc('#commitmentExample').selectOption(String(i));
        await click('#commitmentAnalyze');
        assert.equal(await loc('#commitmentStatus').getAttribute('data-status'),cases[i].expected);
        assert.equal(await loc('#commitmentDate').textContent(),cases[i].date||'—');
        assert.ok(await loc('#commitmentCopy').isDisabled());
        assert.ok(await loc('#commitmentEvents li').count());
      }
      await loc('#commitmentReviewed').check();
      await click('#commitmentCopy');
      assert.ok((await p.evaluate(()=>window.copied)).includes('\n'));
      await loc('#commitmentText').fill('工廠確認 6/19 出貨。\n工廠取消排程，等通知。');
      assert.ok(await loc('#commitmentResult').isHidden());
      assert.ok(await loc('#commitmentCopy').isDisabled());
      await click('#commitmentAnalyze');
      assert.equal(await loc('#commitmentStatus').getAttribute('data-status'),'withdrawn');
      await close();
      for(const width of [320,390,768,1280]){
        const label=lang+' '+width;
        await p.setViewportSize({width,height:874});
        await fits(label);
        for(const key of ['Promise','Proof','Timing','Vendors']){
          await click('#open'+key);
          if(key==='Promise'){
            await loc('#commitmentExample').selectOption('5');
            await click('#commitmentAnalyze');
          }else if(key==='Vendors'){
            await click('[data-action=demo]');
            await loc('.vendor-score').first().waitFor();
          }else if(key==='Proof'){
            await loc('#proof-total[data-count="30"]').waitFor({state:'attached',timeout:18000});
            assert.equal(await loc('#proof-total').getAttribute('data-passed'),'30');
            for(const product of ['lantern','carton','plush']){
              await loc('#proof-product').selectOption(product);
              await loc('#proof-angle').selectOption('12');
              assert.equal(await loc('#proof-result').getAttribute('data-status'),'retake');
              await loc('#proof-angle').selectOption('0');
              assert.equal(await loc('#proof-result').getAttribute('data-status'),'suspect');
            }
          }else await loc('.timing').waitFor();
          await fits(label+' '+key);
          await close();
        }
      }
    }
    await p.goto(url+'?lang=en&tool=vendors');
    await click('[data-action=add]');
    await loc('#p0box [name=name]').fill('Factory Alpha');
    await loc('#p0box [name=skus]').fill('TEST-123');
    await click('#p0box [type=submit]');
    await loc('[data-action=edit]').waitFor();
    await p.reload();
    await loc('[data-action=edit]').waitFor();
    assert.match(await loc('#p0box').textContent(),/Factory Alpha/);
    await close();
    await loc('#notes').fill('工廠確認 5/25 出貨。');
    await click('#openPromise');
    assert.equal(await loc('#commitmentText').inputValue(),'工廠確認 5/25 出貨。');
    assert.deepEqual(problems,[]);
    console.log('PASS bilingual decision tools, 9 examples, draft invalidation, 4 widths, lighting/angle matrix, supplier persistence and unsaved visit handoff.');
  }finally{await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
