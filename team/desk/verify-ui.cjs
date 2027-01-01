// SPDX-License-Identifier: MIT
// Optional DOM smoke check. Run in the team/desk directory with linkedom installed.
'use strict';
const {parseHTML}=require('linkedom'),fs=require('fs'),vm=require('vm'),a=require('assert/strict');
const {document,window}=parseHTML(fs.readFileSync('index.html','utf8'));
const $=id=>document.getElementById(id),txt=id=>$(id).textContent;
let t=10000,saved;
const ctx=vm.createContext({document,URL:class extends URL {static createObjectURL(blob){saved=blob;return 'blob:test'} static revokeObjectURL(){}},Date:{now:()=>t},setTimeout:f=>f(),Blob,console});
for(const script of document.querySelectorAll('script[src]')){
 const src=script.getAttribute('src');vm.runInContext(fs.readFileSync(src,'utf8'),ctx,{filename:src});
}
const tick=()=>new Promise(setImmediate);
async function click(id,dt=700){
  t+=dt;const ctrl=typeof id==='string'?$(id):id;
  a.ok(ctrl,'missing control '+id);ctrl.click();await tick();
}
async function event(id,value){
  $(id).value=value;$(id).dispatchEvent(new window.Event('input'));await tick();
}
async function read(){await click('download');return JSON.parse(await saved.text())}
(async()=>{
 await tick();
 a.equal(txt('message'),'');a.equal($('queue').children.length,4);
 a.equal(txt('phase'),'報價覆核');
 await click('do-RETURN');await click('do-RETRY');
 await click('do-CONFIRM_PRICE');
 await event('major','3');await event('critical','0');
 await click('do-REPORT',5);a.equal(txt('phase'),'輸入抽驗');
 await click('do-REPORT');a.equal(txt('phase'),'待複驗');
 await event('major','1');await event('critical','0');await click('do-REPORT');
 a.equal(txt('phase'),'驗貨覆核');a.match(txt('evidence'),/R2/);
 await click('do-RELEASE');a.equal(txt('phase'),'待登錄實收');
 await click('do-RECEIPT');a.ok(txt('feedback'));a.equal(txt('phase'),'待登錄實收');
 await event('unitsA','688');await event('unitsB','500');await click('do-RECEIPT');
 a.equal(txt('phase'),'追蹤短收');a.match(txt('todo'),/12/);
 await event('balance','13');await click('do-MAKEUP');a.ok(txt('feedback'));
 await event('balance','12');await click('do-MAKEUP');a.equal(txt('phase'),'已結案');
 const done=await read();a.equal(done.current.state.steps[4].handoff.received,1200);
 console.log('PASS human return, delayed clicks, QC holds, receipt required, balance, JSON');
 await click($('metrics').children[2]);a.equal($('queue').children.length,3);
 a.match(txt('problems'),/1 美分/);await click('do-CORRECT');a.equal(txt('phase'),'報價覆核');
 a.equal((await read()).prior.length,1);
 await event('find','PO-203');a.match(txt('problems'),/688/);
 await click($('problems').querySelector('button'));a.equal($('rules').hidden,false);
 a.match(txt('answers'),/PACK-01/);
 await event('question','LT-99 packing');a.match(txt('answers'),/沒有/);
 await event('question','到倉交期');a.match(txt('answers'),/LOG-13/);
 await click('ordersTab');await event('find','PO-204');a.equal(txt('phase'),'暫停交接');
 await click('do-CORRECT');a.equal(txt('phase'),'報價覆核');a.equal((await read()).prior[0].check.unitCents,833);
 await event('find','not present');a.equal($('detail').hidden,true);
 await click('all');await click('fill');const input=$('raw').value;await click('import');
 a.equal($('queue').children.length,5);$('raw').value=input;await click('import');
 a.ok(txt('message'));a.equal($('queue').children.length,5);
 console.log('PASS filters, mismatches, revisions, knowledge, import, duplicate guard');
 await click('leadsTab');a.equal($('results').children.length,5);
 a.match(txt('contact'),/Subject:/);await click($('contact').querySelector('button'));a.doesNotMatch(txt('contact'),/Subject:/);
 await click($('contact').querySelector('button.primary'));a.equal($('orders').hidden,false);
 a.equal($('queue').children.length,6);a.match(txt('account'),/Alderwick/);
 await click('leadsTab');await event('query','harborfoil');a.equal($('contact').children.length,0);
 await event('query','Alderwick');await click($('contact').querySelector('button.primary'));a.equal($('queue').children.length,6);
 console.log('PASS lead search, domain suppression, draft, existing handoff');
})().catch(e=>{console.error(e,txt('message'),txt('feedback'));process.exitCode=1})
