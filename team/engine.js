// SPDX-License-Identifier: MIT
// Serial workflow, two version-bound human checkpoints and no external side effects.
(function(root,make){
  'use strict';
  if(typeof module==='object'&&module.exports)module.exports=make(require('./roles.js'));
  else root.TradeTeam=make(root.TeamRoles);
})(globalThis,function(roles){
  'use strict';
  const {order,names,fields,sample}=roles;
  const copy=x=>JSON.parse(JSON.stringify(x));
  function create({input=sample(),advisor=null,recording=null}={}){
    roles.validate(input);
    if((advisor!==null&&typeof advisor!=='function')||(recording!==null&&(!Array.isArray(recording)||advisor)))
      throw Error('Choose one decision source.');
    const mode=advisor?'local':recording?'replay':'rules';
    const saved=recording?copy(recording):[];
    const blank=i=>({role:order[i],name:names[i],status:'WAITING'});
    const steps=order.map((_,i)=>blank(i));
    let data=copy(input),version=0,busy=false;
    const events=[];
    const first=()=>steps.findIndex(s=>s.status!=='DONE');
    const checkIdle=()=>{if(busy)throw Error('Workflow busy');};
    function log(i,event,detail,metadata={}){
      version++;
      events.push({seq:version,role:order[i],event,detail,...copy(metadata)});
    }
    function snapshot(){
      const i=first();
      const status=i===-1?'COMPLETE':steps[i].status==='WAITING'?'READY':steps[i].status;
      return copy({version,mode,status,active:order[i]||null,input:data,steps,events});
    }
    function checkGate(role,v){
      checkIdle();
      const i=first();
      if(v!==version||i===-1||order[i]!==role||steps[i].status!=='REVIEW'||!['pricing','quality'].includes(role))
        throw Error('No current review for this role and version');
      return i;
    }
    function approve(role,v,{simulated=false}={}){
      if(typeof simulated!=='boolean')throw Error('Invalid review mode');
      const i=checkGate(role,v);
      steps[i].status='DONE';
      steps[i].approvedAt=v;
      log(i,'APPROVE',(simulated?'程式模擬核准第 ':'人工確認第 ')+v+' 版 · 僅限模擬',
        {reviewVersion:v,reviewer:simulated?'simulation':'operator'});
      return snapshot();
    }
    function reject(role,v,reason){
      const i=checkGate(role,v);
      if(typeof reason!=='string'||!reason.trim()||reason.length>200)throw Error('Supply a review reason');
      Object.assign(steps[i],{status:'HOLD',rejected:true,handoff:null,draft:'',draftFor:'',summary:'人工退回 · '+reason.trim()});
      log(i,'REJECT',reason.trim(),{reviewVersion:v});
      return snapshot();
    }
    function patch(changes){
      checkIdle();
      if(!changes||typeof changes!=='object'||Array.isArray(changes))throw Error('Invalid changes');
      const next={...data,...changes};
      const recount=next.major!==data.major||next.critical!==data.critical;
      if(recount&&!Object.hasOwn(changes,'inspection'))next.inspection=data.inspection+1;
      roles.validate(next);
      // The desk collects the first report after price review. R1 is still unused until
      // the quality role has actually evaluated a sample, even after an upstream edit.
      const used=events.some(e=>e.role==='quality'&&['HOLD','REVIEW','DONE'].includes(e.event));
      if(next.inspection<data.inspection||(used&&recount&&next.inspection===data.inspection))
        throw Error('Use a new inspection number');
      const changed=Object.keys(next).filter(k=>next[k]!==data[k]);
      if(!changed.length)return snapshot();
      const i=fields.findIndex(keys=>keys.some(k=>changed.includes(k)));
      if(i<0)throw Error('Unrecognized input');
      const delta=changed.map(field=>({field,before:data[field],after:next[field]}));
      data=copy(next);
      for(let n=i;n<order.length;n++)steps[n]=blank(n);
      log(i,'INVALIDATE',names[i]+'及後續重新檢查 · '+changed.join(', '),{changes:delta});
      return snapshot();
    }
    function retry(){
      checkIdle();
      const i=first();
      if(i<0||steps[i].status!=='HOLD')throw Error('No hold to retry');
      steps[i]=blank(i);
      log(i,'RETRY','重新執行此角色，仍須通過原有檢查。');
      return snapshot();
    }
    async function decide(packet,expected){
      if(advisor){
        try{
          const choice=await advisor(copy(packet));
          if(!packet.choices.some(c=>c.id===choice))throw Error('Unknown choice');
          return {source:'local',choice};
        }catch{return {source:'error',choice:null};}
      }
      if(recording){
        const key=JSON.stringify(packet);
        const item=saved.find(r=>r&&JSON.stringify(r.packet)===key);
        if(item){
          if(!packet.choices.some(c=>c.id===item.choice))return {source:'error',choice:null};
          return {source:'replay',choice:item.choice};
        }
      }
      return {source:'rules',choice:expected};
    }
    async function advance(){
      checkIdle();
      busy=true;
      try{
        for(let i=first();i>=0&&i<order.length&&steps[i].status==='WAITING';i++){
          const r=roles.evaluate(i,data,i?steps[i-1].handoff:null);
          const {source,choice}=await decide(r.packet,r.action);
          const agrees=choice===r.action;
          const status=agrees?r.decision:'HOLD';
          const summary=agrees?r.summary:source==='error'?
            '判讀來源無法使用或建議無效，已暫停。':'AI 與規則不一致，請人工確認後再執行。';
          steps[i]={...blank(i),status,source,choice,expected:r.action,
            summary,details:r.details,packet:r.packet,draft:agrees?r.draft||'':'',
            draftFor:agrees?r.draftFor||'':'',handoff:agrees?r.handoff:null};
          log(i,status,summary,{source,choice,expected:r.action});
          if(status!=='DONE')break;
        }
        return snapshot();
      } finally {busy=false;}
    }
    return Object.freeze({snapshot,advance,approve,reject,patch,retry});
  }
  return Object.freeze({create,sample});
});
