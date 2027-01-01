// SPDX-License-Identifier: MIT
'use strict';
const {createIndex}=require('./knowledge.js');
const {generate}=require('./local/index.js');

async function query(collection,revision,question,useModel=false){
  const index=createIndex(collection);
  const result=index.search({question,revision});
  return useModel ? generate({question,result}) : result;
}
module.exports={query};

if(require.main===module){
  const [revision,question,flag,...extra]=process.argv.slice(2);
  (async()=>{
    if(extra.length||(flag!==undefined&&flag!=='--local'))throw Error('Arguments');
    const chunks=[];
    let size=0;
    for await(const chunk of process.stdin){
      size+=chunk.length;
      if(size>512*1024)throw Error('Collection too large');
      chunks.push(chunk);
    }
    const text=new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks));
    const data=JSON.parse(text);
    if(!data||Object.keys(data).sort().join(',')!=='passages,sku')throw Error('Bad shape');
    const report=await query(data,revision,question,flag==='--local');
    console.log(JSON.stringify(report,null,2));
  })().catch(()=>{
    console.error('Usage: node quote-lab/collection.js B "question" [--local] < collection.json. Check schema and size.');
    process.exitCode=2;
  });
}
