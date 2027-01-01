// SPDX-License-Identifier: MIT
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const {join}=require('node:path');
const M=require('./model');
function run(input){return spawnSync(process.execPath,[join(__dirname,'recheck.js')],{input:JSON.stringify(input),encoding:'utf8'})}
test('recompute the B offer from inputs and ignore saved approval and totals',()=>{
 const s={...M.initial(),simulation:true,version:1,approved:true,projectedGrossUSD:1000000};
 M.edit(s,'review',{ver0:'B',ver1:'B',ver2:'B'});
 const r=run(s);assert.equal(r.status,0);const data=JSON.parse(r.stdout);
 assert.equal(data.approved,false);assert.equal(data.projectedGrossUSD,3350);assert.equal(data.eligibleQuote.landed,7090);
});
test('missing revision reports a hold, malformed data fails without echoing payload',()=>{
 const s={...M.initial(),simulation:true,version:1};
 const hold=run(s);assert.equal(hold.status,2);assert.equal(JSON.parse(hold.stdout).projectedGrossUSD,null);
 s.data.qty='demo-private-value';const invalid=run(s);
 assert.equal(invalid.status,1);assert.doesNotMatch(invalid.stderr,/demo-private-value/);
});

