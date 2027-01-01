// SPDX-License-Identifier: MIT
// Warm local parsing and classification only. Excludes page load, typing and human review.
'use strict';
const {performance}=require('node:perf_hooks');
const {create}=require('./engine.js');
const cases=require('./final-set.json');
const input={site:'DEMO',date:'2027-01-01',asOf:'2027-01-02',notes:cases.map(c=>c.text).join('\n')};
for(let i=0;i<10;i++)create(input);
const times=[];
for(let i=0;i<100;i++){
  const start=performance.now();
  const board=create(input);
  times.push(performance.now()-start);
  if(board.items.length!==cases.length)throw Error('Unexpected observation count');
}
times.sort((a,b)=>a-b);
console.log(JSON.stringify({node:process.version,platform:process.platform,lines:cases.length,
  runs:times.length,p50Ms:+times[49].toFixed(2),p95Ms:+times[94].toFixed(2)}));
