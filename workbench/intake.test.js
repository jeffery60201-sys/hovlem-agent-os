// SPDX-License-Identifier: MIT
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { parse } = require('./ocr');

// Run the real form handlers with just their DOM inputs, no browser or OCR install.
function intake() {
  const doc = parse('PO: PO-782\nP-20 300 5.20 1560.00\nTOTAL USD 1560.00');
  const ui = { fields:{}, fail:false, accept:false, prompts:0 };
  function element() {
    return {
      value:'', dataset:{}, children:[], files:[], events:{},
      addEventListener(key,fn){this.events[key]=fn;},
      append(...nodes){this.children.push(...nodes);},
      replaceChildren(...nodes){this.children=nodes;},
      setAttribute(){}, scrollIntoView(){}, reset(){this.value='';}
    };
  }
  const page = fs.readFileSync(path.join(__dirname,'public','index.html'),'utf8');
  for(const [,id] of page.matchAll(/\bid="([^"]+)"/g))ui.fields[id]=element();
  const field = id=>ui.fields[id];
  const window = {confirm(){ui.prompts++;return ui.accept;}};
  const document = {
    body:{classList:{add(){},remove(){}}}, getElementById:field,
    createElement:element, querySelectorAll:()=>[]
  };
  const fetch = async()=>({
    ok:!ui.fail, status:ui.fail?422:200, blob:async()=>({size:32}),
    json:async()=>ui.fail?{error:'無法辨識此文件。'}:doc
  });
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'public','app.js'),'utf8'),
    {window,document,fetch,location:{protocol:'file:'}});
  return ui;
}

test('failed imports preserve edits and a cancelled replacement keeps the old PO', async()=>{
  const ui=intake();
  const {po,submitOrder,purchaseFile,samplePdf,confirmed,message}=ui.fields;
  po.value='PO-OLD';
  submitOrder.events.input({target:po});
  purchaseFile.files=[{name:'new.txt',size:32}];
  ui.fail=true;
  await samplePdf.events.click();
  assert.equal(po.value,'PO-OLD');
  await purchaseFile.events.change();
  assert.match(message.textContent,/無法辨識/);
  assert.equal(po.value,'PO-OLD');
  assert.equal(ui.prompts,0);
  ui.fail=false;
  await purchaseFile.events.change();
  assert.equal(ui.prompts,1);
  assert.equal(po.value,'PO-OLD');
  ui.accept=true;
  confirmed.checked=true;
  await purchaseFile.events.change();
  assert.equal(po.value,'PO-782');
  assert.equal(ui.fields.items.children.length,1);
  assert.equal(confirmed.checked,false);
  ui.accept=false;
  await samplePdf.events.click();
  assert.equal(ui.prompts,3);
  assert.match(ui.fields.method.textContent,/new\.txt/);
});

test('failed or declined SOP imports preserve both the title and edited text', async()=>{
  const ui=intake();
  const {docTitle,docText,sopFile}=ui.fields;
  docTitle.value='QC-14 B';
  docText.value='修訂中';
  sopFile.files=[{name:'new.txt',size:32}];
  for(const fail of [true,false]){
    ui.fail=fail;
    await sopFile.events.change();
    assert.equal(docTitle.value,'QC-14 B');
    assert.equal(docText.value,'修訂中');
  }
  assert.equal(ui.prompts,1);
  ui.accept=true;
  await sopFile.events.change();
  assert.equal(docTitle.value,'new.txt');
  assert.match(docText.value,/PO-782/);
});
