// SPDX-License-Identifier: MIT
// Exercise the shipped page scripts with a small, in-memory DOM adapter.
'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8');
const page = read('index.html');

function preview() {
  function element() {
    return {
      textContent:'', value:'', events:{},
      addEventListener(event, fn){ this.events[event]=fn; },
      trigger(event){ return this.events[event]({target:this}); },
      replaceChildren(...children){ this.children=children; },
      focus(){}, setAttribute(key,val){ this[key]=val; }, removeAttribute(key){delete this[key];}
    };
  }
  const fields = {};
  for (const [, id] of page.matchAll(/\bid="([^"]+)"/g)) {
    assert.ok(!fields[id], 'Duplicate ID '+id);
    fields[id]=element();
  }
  const steps = Array.from({length:4}, element);
  const document = {
    createElement: element,
    getElementById:id=>fields[id],
    querySelectorAll:selector=>selector==='.stages li'?steps:[]
  };
  // No network, module loader, model or file APIs are available to the scripts.
  const browser=vm.createContext({document});
  vm.runInContext('globalThis.window = globalThis',browser);
  for (const [,src] of page.matchAll(/<script src="([^"]+)"/g)) {
    vm.runInContext(read(src),browser,{filename:src});
  }
  return {fields, steps, click:id=>fields[id].trigger('click')};
}

test('the static preview uses only packaged scripts, CSS and local sample documents', () => {
  const paths = [...page.matchAll(/\b(?:href|src)="([^"]+)"/g)].map(m=>m[1]);
  assert.ok(paths.includes('../workbench/ocr/sample-po.pdf'));
  for (const file of paths) {
    if (file.startsWith('https://github.com/')) continue;
    assert.ok(fs.statSync(path.join(__dirname,file.split('#')[0])).isFile(),file);
  }
  assert.match(page,/default-src 'none'/);
  assert.doesNotMatch(page,/<script[^>]+src="https?:/);
});

test('the browser walkthrough blocks a mismatched draft and self-approval, then deducts stock once', () => {
  const {fields:f, steps, click}=preview();
  assert.equal(f.qty.textContent,'500 件');
  assert.equal(f.total.textContent,'US$2,546.00');
  click('secondary');
  assert.match(f.result.textContent,/P-20/);
  click('primary');
  assert.equal(f.total.textContent,'US$2,540.00');
  click('secondary');
  assert.match(f.result.textContent,/總額吻合/);
  assert.equal(f.qty.textContent,'503 件');
  click('primary');
  click('primary');
  assert.equal(steps[1]['aria-current'],'step');
  click('secondary');
  assert.match(f.result.textContent,/不能自行覆核/);
  click('primary');
  assert.match(f.actor.textContent,/Morgan/);
  click('primary');
  click('primary');
  assert.equal(f.ledger.hidden,false);
  assert.deepEqual([f.s20.textContent,f.s21.textContent],['700','600']);
  click('primary');
  assert.match(f.result.textContent,/庫存維持不變/);
  assert.deepEqual([f.s20.textContent,f.s21.textContent],['700','600']);
  click('reset');
  assert.equal(f.ledger.hidden,true);
  assert.equal(f.p20.value,'320');
});

test('browser SOP evidence respects revision, removes stale citations and never changes the order', async () => {
  const {fields:f, click}=preview();
  f.question.value='P-20 B 版孔徑';
  await click('search');
  assert.match(f.citation.textContent,/QC-14.*L1/);
  assert.match(f.excerpt.textContent,/11\.95.*12\.05/);
  f.question.value='P-20 A 版孔徑';
  f.question.trigger('input');
  assert.equal(f.excerpt.textContent,'');
  await click('search');
  assert.match(f.citation.textContent,/查無/);
  assert.match(f.estimate.textContent,/5\.10.*2,040\.00/);
  f.ask.value='501';
  f.ask.trigger('input');
  assert.match(f.estimate.textContent,/暫不估價/);
  assert.equal(f.total.textContent,'US$2,546.00');
});
