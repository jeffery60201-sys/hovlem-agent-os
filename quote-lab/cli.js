// SPDX-License-Identifier: MIT
// Deliberately narrow consumer for the two local tools. Never pass a path over MCP.
'use strict';
const {spawn}=require('node:child_process');
const {createInterface}=require('node:readline');
const path=require('node:path');
const {readQuote}=require('./ocr');

async function run(file,warehouseDays,question='LT-12 燈數和到倉天數') {
  if(!Number.isInteger(warehouseDays)||warehouseDays<1||warehouseDays>365)throw Error('Invalid deadline.');
  const text=await readQuote(file);
  if(text.length>8192)throw Error('Quote exceeds 8192 characters.');
  const proc=spawn(process.execPath,[path.join(__dirname,'mcp/server.js')],{
    stdio:['pipe','pipe','inherit'],windowsHide:true,timeout:12000
  });
  const channel=createInterface({input:proc.stdout,crlfDelay:Infinity});
  const lines=channel[Symbol.asyncIterator]();
  let seq=0;
  proc.stdin.on('error',()=>channel.close());
  proc.on('error',()=>channel.close());
  const send=data=>proc.stdin.write(JSON.stringify({jsonrpc:'2.0',...data})+'\n');
  async function request(method,params){
    const id=++seq;
    send({id,method,params});
    const row=await lines.next();
    if(row.done)throw Error('MCP process stopped before responding.');
    const msg=JSON.parse(row.value);
    if(msg.id!==id||msg.jsonrpc!=='2.0'||!msg.result||msg.result.isError)throw Error('MCP request failed. Verify input format.');
    return msg.result;
  }
  try {
    const init=await request('initialize',{protocolVersion:'2025-11-25',capabilities:{},
      clientInfo:{name:'quote-lab-check',version:'1.0.0'}});
    if(init.protocolVersion!=='2025-11-25'||!init.capabilities.tools)throw Error('Incompatible server.');
    send({method:'notifications/initialized'});
    const {tools}=await request('tools/list',{});
    if(!['quote_review','search_sop'].every(n=>tools.some(t=>t.name===n)))throw Error('Required tools missing.');
    const review=(await request('tools/call',{name:'quote_review',arguments:{text,warehouseDays}})).structuredContent;
    // Review the current buyer specification, even when the supplier sent a superseded quote.
    const knowledge=(await request('tools/call',{name:'search_sop',arguments:{question,revision:'B'}})).structuredContent;
    return {server:init.serverInfo.name,protocol:init.protocolVersion,review,knowledge};
  } finally {
    proc.stdin.end();
    channel.close();
  }
}
module.exports={run};
if(require.main===module){
  const [file=path.join(__dirname,'ocr/sample.txt'),days='45',question,...extra]=process.argv.slice(2);
  if(extra.length || !/^[1-9]\d{0,2}$/.test(days) || Number(days)>365){
    console.error('Usage: node quote-lab/cli.js [sample-file] [1-365] [question]');
    process.exitCode=2;
  } else {
    run(file,Number(days),question).then(x=>console.log(JSON.stringify(x,null,2))).catch(()=>{
      console.error('Check the local quote file, OCR engine, question length and MCP process. See quote-lab/README.md.');
      process.exitCode=2;
    });
  }
}
