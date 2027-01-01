#!/usr/bin/env node
// SPDX-License-Identifier: MIT
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {openArchive}=require('./archive.js');
const desk=require('./core.js');
const leads=require('./prospects.js');
const {createAdvisor}=require('../advisor.js');
const print=x=>process.stdout.write(JSON.stringify(x,null,2)+'\n');
const help=`node team/desk/local.js sample | lead-sample | import | add-leads | leads [term]
node team/desk/local.js history [term] | audit <set-id> | rules <term>
node team/desk/local.js review <PO-id> <days> [--local]
Import and add-leads read a JSON array from standard input. Use fictional data.`;

async function incoming(){
  const chunks=[];let size=0;
  for await(const part of process.stdin){
    size+=part.length;
    if(size>4*1024*1024)throw Error('Input too large');
    chunks.push(part);
  }
  return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)));
}
function location(){
  const root=path.resolve(process.env.HOVLEM_DESK_DIR||path.join(process.env.LOCALAPPDATA||os.homedir(),'.hovlem-desk'));
  const rel=path.relative(path.resolve(__dirname,'../..'),root);
  if(!rel||(!rel.startsWith('..'+path.sep)&&rel!=='..'&&!path.isAbsolute(rel)))
    throw Error('Keep the archive outside the repository');
  fs.mkdirSync(root,{recursive:true,mode:0o700});
  return path.join(root,'history.sqlite');
}
async function review(archive,po,days,local){
  if(!process.stdin.isTTY||!process.stderr.isTTY)throw Error('Use an interactive terminal');
  const bundle=archive.load(po);
  const flow=await desk.open(bundle.documents,{days,advisor:local?createAdvisor():null});
  const io=require('node:readline/promises').createInterface({input:process.stdin,output:process.stderr});
  const ask=async q=>(await io.question(q+' ')).trim();
  const count=async q=>{
    const answer=await ask(q);
    if(!/^(0|[1-9][0-9]{0,3})$/.test(answer))throw Error('Enter an integer');
    return Number(answer);
  };
  try{
    for(;;){
      const s=flow.snapshot();
      archive.record(bundle.id,s);
      const step=s.state?.steps.find(x=>x.role===s.state.active);
      console.error(JSON.stringify({po,version:bundle.id,phase:s.phase,issues:s.check.issues,
        summary:step?.summary,details:step?.details,draft:step?.draft,source:step?.source},null,2));
      let action,values={};
      if(['PRICE','QUALITY'].includes(s.phase)){
        const approve=(await ask('Type REVIEWED to accept this simulated '+s.phase+' gate. Anything else returns it.'))==='REVIEWED';
        action=approve?(s.phase==='PRICE'?'CONFIRM_PRICE':'RELEASE'):'RETURN';
      }else if(['INSPECT','REINSPECT'].includes(s.phase)){
        if((await ask('Enter REPORT for a new 80-unit inspection or press Enter to stop.'))!=='REPORT')break;
        action='REPORT';values={major:await count('Major defects?'),critical:await count('Critical defects?')};
      }else if(s.phase==='RECEIVE'){
        if((await ask('Enter RECEIPT only when both batches arrived or press Enter to stop.'))!=='RECEIPT')break;
        action='RECEIPT';values={a:await count('A received (1–700)?'),b:await count('B received (500 only)?')};
      }else if(s.phase==='SHORT'){
        if((await ask('Enter MAKEUP for one full balancing receipt or press Enter to stop.'))!=='MAKEUP')break;
        action='MAKEUP';values={quantity:await count('Additional units received?')};
      }else break;
      if(archive.load(po).id!==bundle.id)throw Error('Document set changed');
      await flow.act(action,s.revision,values);
    }
    const result=flow.snapshot();
    print(result);
    if(result.phase==='DISAGREE')process.exitCode=2;
  }finally{io.close();}
}
async function main(args){
  const [command,term='',days,flag]=args;
  if(!command||command==='--help'){console.log(help);return;}
  if(command==='sample')return print(desk.sample());
  if(command==='lead-sample')return print(leads.sample());
  if(command==='rules')return print(desk.lookup(term));
  const archive=openArchive(location());
  try{
    if(command==='import'&&args.length===1)return print(archive.save(await incoming()));
    if(command==='add-leads'&&args.length===1)return print({added:archive.addProspects(await incoming())});
    if(command==='leads'&&args.length<=2)return print(archive.search(term));
    if(command==='history'&&args.length<=2)return print(archive.history(term));
    if(command==='audit'&&args.length===2&&/^[1-9]\d*$/.test(term))return print(archive.audit(Number(term)));
    if(command==='review'&&args.length>=3&&args.length<=4&&(!flag||flag==='--local'))
      return await review(archive,term,Number(days),flag==='--local');
    throw Error('Invalid command');
  }finally{archive.close();}
}
main(process.argv.slice(2)).catch(()=>{
  console.error('Stopped. Check input format, order ID, review step, model and local archive.\n'+help);
  process.exitCode=2;
});
