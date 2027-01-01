// SPDX-License-Identifier: MIT
// Read-only check of a Trade Studio JSON export. Never trust stored approvals.
'use strict';
const M=require('./model');
function recompute(input) {
  if(input?.version!==1 || input.simulation!==true) throw Error('Expected a Studio simulation export');
  const d=M.validate(input.data),r=M.result(d);
  const holds=M.stages.flatMap(t=>M.check(t.id,d,r).map(reason=>({step:t.id,reason})));
  const row=r.b.best;
  return {simulation:true,approved:false,holds,eligibleQuote:row?{id:row.id,units:row.units,total:row.total,landed:row.landed}:null,
    projectedGrossUSD:holds.length?null:r.margin[0].profit,requiredReview:true};
}
if(require.main===module)(async()=>{
  const bytes=[];let size=0;
  for await(const part of process.stdin){
    size+=part.length;if(size>10000000)throw Error('Input too large');bytes.push(part);
  }
  const result=recompute(JSON.parse(Buffer.concat(bytes).toString('utf8')));
  console.log(JSON.stringify(result,null,2));
  if(result.holds.length) process.exitCode=2;
})().catch(()=>{console.error('Invalid or oversized simulation. Supply one full Studio JSON export.');process.exitCode=1});
module.exports=recompute;

