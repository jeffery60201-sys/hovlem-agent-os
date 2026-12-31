// SPDX-License-Identifier: MIT
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const vm = require('node:vm');
const publicBase = 'https://jeffery60201-sys.github.io/hovlem-agent-os/';

// Run the same scripts as the two standalone HTML files, without a network or DOM dependency.
class Control {
  constructor() { this.dataset={}; this.events={}; this.attributes={}; }
  addEventListener(type,fn) { this.events[type]=fn; }
  setAttribute(name,value) { this.attributes[name]=value; }
  click() { if(!this.disabled)return this.events.click(); }
  focus() { this.focused=true; }
  select() { this.selected=true; }
  append() {}
  replaceChildren() {}
}

function load(folder,hash='',clipboard) {
  const read = name=>readFileSync(resolve(__dirname,'..',folder,name),'utf8');
  const html=read('index.html');
  const controls=new Map();
  const events={};
  for(const [,id] of html.matchAll(/\bid="([\w-]+)"/g))controls.set(id,new Control());
  const get=id=>controls.get(id);
  const document={
    getElementById:get,
    createElement:()=>new Control(),
    querySelectorAll(selector) {
      const key=selector.slice(6,-1);
      return Array.from(html.matchAll(new RegExp('data-'+key+'="(\\w+)"','g')),([,value])=>{
        const button=new Control();
        button.dataset[key]=value;
        controls.set(key+value,button);
        return button;
      });
    }
  };
  const entries=[{hash,state:null}];
  let index=0;
  const location={hash,href:'file:///example/private/index.html?raw=internal'+hash};
  const history={
    get state() { return entries[index].state; },
    replaceState(state) { entries[index].state=state; },
    pushState(state,title,newHash) {
      location.hash=newHash;
      index++;
      entries.splice(index,entries.length,{state,hash:newHash});
    },
    go(delta) {
      index+=delta;
      location.hash=entries[index].hash;
      events.hashchange();
    },
    jump(newHash) {
      this.pushState(null,'',newHash);
      events.hashchange();
    }
  };
  const ctx=vm.createContext({document,location,history,navigator:{clipboard},
    addEventListener(name,handler) { events[name]=handler; }});
  for(const [,name] of html.matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(name),ctx);
  return {get,history,location};
}

test('all twelve factory links restore the requested panel and mode',async()=>{
  for(let page=1;page<=4;page++)for(let scene=1;scene<=3;scene++){
    const hash='#'+page+'-'+scene;
    let copy;
    const {get}=load('industrial',hash,{writeText:s=>{copy=s;}});
    assert.equal(get('page'+(page-1)).attributes['aria-pressed'],'true');
    assert.equal(get('scene'+(scene-1)).attributes['aria-pressed'],'true');
    await get('share').click();
    assert.equal(copy,publicBase+'industrial/'+hash);
  }
});

test('all twelve quote links restore the requested phase and deadline without review state',async()=>{
  for(const [p,phase] of ['original','change','partial','updated'].entries()){
    for(const [d,days] of [33,45,50].entries()){
      const hash='#'+(p+1)+'-'+(d+1);
      let copy;
      const {get}=load('case',hash,{writeText:s=>{copy=s;}});
      assert.equal(get('phase'+phase).attributes['aria-pressed'],'true');
      assert.equal(get('days'+days).attributes['aria-pressed'],'true');
      assert(!get('tag').textContent.includes('試算已核對'));
      get('review').click();
      await get('share').click();
      assert.equal(copy,publicBase+'case/'+hash);
    }
  }
});

test('Back and Forward restore factory presets, never custom measurements or queries',async()=>{
  let copy;
  const {get,location,history}=load('industrial','',{writeText:s=>{copy=s;}});
  get('page1').click();
  get('mm0').value='12.0501';
  get('mm0').events.input();
  await get('share').click();
  assert.equal(copy,publicBase+'industrial/#2-2');
  get('page3').click();
  get('query').value='internal revised order';
  get('query').events.input();
  await get('share').click();
  assert.equal(copy,publicBase+'industrial/#4-1');
  assert.equal(location.hash,'#4-1');
  history.go(-1);
  assert.equal(get('mm0').value,'12.06');
  history.go(1);
  assert(!get('query').value.includes('internal'));
  get('scene1').click();
  assert.equal(location.hash,'#4-2');
});

test('Back, Forward, native section anchors and reset keep quote decisions consistent',()=>{
  const {get,history,location}=load('case');
  get('phaseupdated').click();
  get('days50').click();
  assert.equal(location.hash,'#4-3');
  get('review').click();
  history.jump('#products');
  get('days33').click();
  assert.equal(get('total').textContent,'暫停選商');
  history.go(-1);
  assert.equal(get('total').textContent,'US$6,160');
  assert.equal(get('review').disabled,false);
  history.go(1);
  assert.equal(get('total').textContent,'暫停選商');
  get('reset').click();
  assert.equal(location.hash,'#1-2');
  assert.equal(get('total').textContent,'US$6,420');
});

test('malformed fragments, local paths and query strings cannot leak through manual copy',async()=>{
  for(const folder of ['case','industrial']){
    for(const hash of ['#4-3?raw=internal','#5-9','#0-2','#demo-untrusted']){
      const {get}=load(folder,hash,{writeText:async()=>{throw Error('denied');}});
      await get('share').click();
      const field=get('permalink');
      assert(field.selected&&field.focused&&!field.hidden);
      assert.equal(field.value,publicBase+folder+'/#1-2');
      get(folder==='case'?'days50':'scene2').click();
      assert.equal(field.hidden,true);
      assert.equal(field.value,'');
    }
  }
});

test('an older clipboard result cannot display stale feedback after a selection change',async()=>{
  let finish;
  const {get}=load('case','#4-3',{writeText:()=>new Promise(resolve=>{finish=resolve;})});
  const pending=get('share').click();
  get('days45').click();
  finish();
  await pending;
  assert.equal(get('feedback').textContent,'');
});
