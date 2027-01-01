// SPDX-License-Identifier: MIT
(function(root){
  'use strict';
  const $=id=>document.getElementById(id);
  function mount({T,make,board,demo,english}){
    const keys=['Promise','Vendors','Timing','Proof'];
    const box=$('p0box'), slot=$('p0content'), badge=$('timingBadge');
    const actions={run:'generate',asr:'generate',addPhoto:'import',addTranscript:'import',
      save:'save',load:'import',new:'clear',sample:'sample',commitmentAnalyze:'generate',
      commitmentCopy:'copy',commitmentReviewed:'review',copy:'copy',copyWeek:'copy',
      download:'export',downloadWeek:'export',csv:'export',report:'generate',revert:'undo'};
    function activity(event){
      if(!VisitTiming.active())return;
      const el=event.target.closest(event.type==='click'?'button':'input,select,textarea');
      if(!el||el.closest('.timing')||el.id==='p0close'||el.id==='openTiming')return;
      const op=actions[el.id]||actions[el.dataset.action]||
        (event.type==='change'?'edit':'check');
      VisitTiming.record(op);
    }
    function update(){
      const phase=VisitTiming.active();
      badge.hidden=!phase;
      const name=({human:T('人工','Manual'),ai:'AI',review:T('覆核','Review')})[phase]||'';
      if(badge.textContent!==name)badge.textContent=name;
    }
    function speechInfo(target){
      const info=make('details','','speechProof');
      info.append(make('summary',T('語音驗證與限制','Speech tests and limits')),
        make('p',T('實測使用合成英文、中文與中英混合語音，並加入白噪音。檢查日期、件數、人名或款號及動作。模型會漏字或誤解日期，請逐欄對照原音。','Tests use synthetic English, Mandarin and mixed speech with and without white noise. Check the date, quantity, name or SKU and action against the audio. Dates can be wrong.')));
      const link=make('a',T('查看測試結果與重跑步驟 ↗','Results and instructions ↗'));
      link.href='https://github.com/jeffery60201-sys/hovlem-agent-os/blob/main/visit/PILOT.md';
      link.target='_blank';link.rel='noopener noreferrer';
      info.append(link);target.append(info);
    }
    async function open(key){
      const host=make('div');
      slot.replaceChildren(host);
      $('p0title').textContent=$('open'+key).querySelector('span').textContent;
      box.showModal();box.scrollTop=0;
      const en=english();
      try{
        if(key==='Promise'){
          VisitCommitmentUI.mount(host,{en,notes:demo()&&board()?'':$('notes').value.trim()});
        }else if(key==='Vendors'){
          if(demo())slot.prepend(make('p',T('目前主頁為範例。要儲存訪廠快照，請先建立自己的訪廠紀錄。','Start your own visit before saving a snapshot. The home page is showing a sample.'),'demoInfo'));
          await VisitVendors.mount(host,{en,board:()=>demo()?null:board()});
        }else if(key==='Timing'){
          VisitTiming.mount(host,{en});
        }else if(key==='Proof'){
          speechInfo(slot);
          VisitProof.mount(host,{en});
        }
      }catch(err){
        host.replaceChildren(make('p',T('工具載入失敗。請檢查本機儲存權限，或重新開啟完整網頁。','Unable to open this tool. Check local storage access or reload the complete page.'),'error'));
        console.error('Visit tool unavailable',key,err.name);
      }
    }
    for(const type of ['click','change'])document.addEventListener(type,activity,true);
    document.addEventListener('click',update);
    window.setInterval(update,1000);
    $('p0close').onclick=()=>box.close();
    box.addEventListener('close',()=>{if(!box.open)slot.replaceChildren();update();});
    for(const key of keys)$('open'+key).onclick=()=>open(key);
    const initial=new URLSearchParams(location.search).get('tool');
    const key=keys.find(k=>k.toLowerCase()===initial);
    if(key)open(key);
  }
  root.VisitPilot={mount};
})(globalThis);
