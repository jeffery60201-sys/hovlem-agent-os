#!/usr/bin/env node
// SPDX-License-Identifier: MIT
'use strict';
const {create,sample}=require('./engine.js');
const {createAdvisor}=require('./advisor.js');

const help='node team/cli.js [--replay | --local] [--interactive | [--stdin] [--simulate-reviews]]';
async function readInput(){
  const chunks=[];let bytes=0;
  for await(const chunk of process.stdin){
    bytes+=chunk.length;
    if(bytes>16384)throw Error('Input too large');
    chunks.push(chunk);
  }
  const data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)));
  if(!data||typeof data!=='object'||Array.isArray(data))throw Error('Expected an object');
  return {...sample(),...data};
}
async function main(args){
  const seen=new Set(args),on=k=>seen.has('--'+k);
  if(on('help')){console.log(help);return;}
  if(seen.size!==args.length||args.some(a=>!['--replay','--local','--stdin','--interactive','--simulate-reviews'].includes(a))||
     (on('replay')&&on('local'))||(on('interactive')&&(on('stdin')||on('simulate-reviews')||!process.stdin.isTTY)))throw Error('Usage');
  const flow=create({input:on('stdin')?await readInput():sample(),
    advisor:on('local')?createAdvisor():null,recording:on('replay')?require('./replay.js'):null});
  const term=on('interactive')?require('node:readline/promises').createInterface({input:process.stdin,output:process.stderr}):null;
  try {
    let s=await flow.advance();
    while(s.status==='REVIEW'&&(term||on('simulate-reviews'))){
      if(term){
        const step=s.steps.find(v=>v.role===s.active);
        console.error(JSON.stringify({role:step.role,summary:step.summary,details:step.details,draft:step.draft},null,2));
        const response=await term.question('Simulated order only. Type REVIEWED to continue, otherwise return for corrections: ');
        if(response!=='REVIEWED'){s=flow.reject(s.active,s.version,'Returned by CLI reviewer');break;}
      }
      flow.approve(s.active,s.version,{simulated:on('simulate-reviews')});
      s=await flow.advance();
    }
    console.log(JSON.stringify({reviewMode:term?'interactive':on('simulate-reviews')?'simulated':'stop-at-gate',...s},null,2));
    if(s.steps.some(v=>v.source==='error'))process.exitCode=2;
  } finally {term?.close();}
}
main(process.argv.slice(2)).catch(()=>{
  console.error('Check the scenario and flags. '+help);
  process.exitCode=2;
});
