// SPDX-License-Identifier: MIT
// Public field tools. Only explicit, reviewed text flows back to the visit tracker.
(function(root){
  'use strict';
  const $=id=>document.getElementById(id);
  const H=VisitHistory, V=VisitVision;
  function mount(api){
    const {T,word,make,board,demo,addNotes,english,localDate}=api;
    const dialog=$('tools'),msg=text=>{$('toolMsg').textContent=text;};
    const exit=()=>dialog.close();
    const audio=VisitSpeech.mount({...api,exit});
    const show=(id,visible)=>{$(id).hidden=!visible;};
    const put=(id,text)=>{$(id).textContent=text;};
    let active='';
    function download(text,filename,type){
      const url=URL.createObjectURL(new Blob([text],{type:type+';charset=utf-8'}));
      const a=make('a');a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(url),4000);
    }
    function open(name){
      active=name;msg('');
      put('tool-title',$('tool-'+name).querySelector('span').textContent);
      show('audioSection',name==='audio');show('photoSection',name==='photo');
      show('bookSection',name==='history'||name==='week');
      if(name==='audio')audio.open();
      if(name==='photo'){
        if(!photosReady)displayExample('defect');
        else compare(false);
      }
      if(name==='history'||name==='week')prepareBook();
      if(!dialog.open)dialog.showModal();
      dialog.scrollTop=0;
    }
    for(const name of ['audio','photo','history','week'])$('tool-'+name).onclick=()=>open(name);
    $('tool-exit').onclick=exit;
    dialog.addEventListener('close',()=>{if(active==='audio')audio.leave();});

    // Paired photos. Never store the uploaded file, metadata or pixel buffer in the ledger.
    const W=384, height=256;
    const canvas=['reference','inspection'].map(id=>$(id).getContext('2d',{willReadFrequently:true}));
    let frames=[null,null],photosReady=false,illustration=false,photoToken=0;
    const paint=(ctx,pixels)=>{
      ctx.clearRect(0,0,W,height);
      if(pixels)ctx.putImageData(new ImageData(pixels,W,height),0,0);
    };
    function compare(resetNote=true){
      const write=text=>put('visionStatus',text);
      canvas.forEach((ctx,i)=>paint(ctx,frames[i]));
      if(resetNote)$('photoNote').value='';
      $('addPhoto').disabled=true;
      $('photoNote').disabled=true;
      if(!frames.every(Boolean)){
        delete $('visionStatus').dataset.state;
        write(T('請選取兩張照片。範例與上傳照片不會混用。','Choose both photos. Examples are kept separate from your uploads.'));return;
      }
      const r=V.compare(...frames,W,height);
      $('visionStatus').dataset.state=r.status;
      if(r.status==='retake'){
        write(r.reason==='alignment'?T('請重拍，兩張照片的位置或構圖差異太大。','Retake. Check positioning and framing.'):
          T('請重拍，影像細節或曝光不足。','Retake. Check focus and lighting.'));return;
      }
      $('photoNote').disabled=false;
      $('addPhoto').disabled=false;
      const ctx=canvas[1];
      const prefix=illustration?T('虛構樣圖 · ','Synthetic · '):'';
      if(!r.boxes.length){
        write(prefix+T('未發現明顯差異。仍需目視檢查。','No large differences found. Check visually.'));
        return;
      }
      const terms={dark:T('偏暗','darker'),light:T('偏亮','lighter'),color:T('色差','color')};
      r.boxes.forEach(({x,y,w,h},i)=>{
        ctx.lineWidth=2;ctx.strokeStyle='#ff562d';ctx.strokeRect(x-2,y-2,w+4,h+4);
        const tx=Math.max(1,Math.min(W-23,x-2)),ty=Math.max(0,y-20);
        ctx.fillStyle='#ad3316';ctx.fillRect(tx,ty,22,18);
        ctx.fillStyle='white';ctx.font='bold 12px sans-serif';ctx.fillText(String(i+1),tx+4,ty+13);
      });
      const summary=r.boxes.slice(0,5).map((b,i)=>'#'+(i+1)+' '+terms[b.kind]).join(' · ');
      write(prefix+T('疑似差異 '+r.boxes.length+' 處','Flagged regions · '+r.boxes.length)+'　'+summary);
      if(resetNote)$('photoNote').value=illustration?
        T('提燈星飾未亮，外殼疑似刮傷，請複驗。','The lantern star is unlit and the housing appears scratched. Please retest.'):
        T('比對核准樣發現 '+r.boxes.length+' 處疑似差異，請目視複驗。','Please inspect '+r.boxes.length+' areas that differ from the approved sample.');
    }
    function displayExample(mode){
      photoToken++;photosReady=true;illustration=true;msg('');
      const pair=V.sample(mode);
      frames=[pair.reference,pair.sample];compare();
    }
    function resetPhotos(){
      photoToken++;illustration=false;photosReady=true;frames=[null,null];
      delete $('visionStatus').dataset.state;msg('');compare();
    }
    $('clearPhotos').onclick=resetPhotos;
    for(const m of ['clean','defect','retake'])$(m).onclick=()=>displayExample(m);
    for(const [i,id,pick] of [[0,'refFile','pickRef'],[1,'shotFile','pickShot']]){
      $(pick).onclick=()=>$(id).click();
      $(id).onchange=async()=>{
        const file=$(id).files[0];$(id).value='';
        if(!file)return;
        if(illustration)resetPhotos();
        const run=++photoToken;
        frames[i]=null;compare();msg('');
        let bmp;
        try{
          if(!['image/jpeg','image/png','image/webp'].includes(file.type) || !file.size || file.size>10*1024*1024)throw Error();
          bmp=await createImageBitmap(file);
          if(run!==photoToken)return;
          if(bmp.width*bmp.height>30000000||Math.min(bmp.width,bmp.height)<96)throw Error();
          const ctx=canvas[i],scale=Math.max(W/bmp.width,height/bmp.height);
          ctx.fillStyle='#fff';ctx.fillRect(0,0,W,height);
          ctx.drawImage(bmp,(W-scale*bmp.width)/2,(height-scale*bmp.height)/2,bmp.width*scale,bmp.height*scale);
          frames[i]=ctx.getImageData(0,0,W,height).data;compare();
        }catch{
          if(run===photoToken)msg(T('無法解碼，請用短邊 96 像素以上、3,000 萬畫素以內的 JPG、PNG 或 WebP。','Choose a supported image, at least 96 px on each side and at most 30 MP.'));
        }finally{bmp?.close();}
      };
    }
    $('addPhoto').onclick=()=>{
      if($('addPhoto').disabled)return;
      try{
        const note=$('photoNote').value.trim();
        if(!note)throw Error();
        addNotes((illustration?T('【虛構樣圖】','[Synthetic] '):'')+note);
        resetPhotos();exit();
      }catch{msg(T('請核對內容。每行最多 600 字，整份紀錄最多 50 行。','Review the text. Use up to 600 characters per line, 50 total.'));}
    };

    // The fictional ledger is separate, never automatically mixed into user history.
    const example=H.demo();
    let history=[],unsaved=false,preview=demo(),lastBoard=null,weekText='';
    let cutoff='',exampleEnd='2027-01-02';
    const pct=n=>n==null?'—':n+'%';
    function prepareBook(){
      const b=board();
      if(b && b!==lastBoard){
        if(!demo() && !history.length){preview=false;cutoff=b.asOf;}
        if(!cutoff)cutoff=b.asOf;
        if(lastBoard && (lastBoard.date!==b.date || lastBoard.site!==b.site)){
          $('visitId').value='';$('supplier').value='';
        }
        lastBoard=b;
      }
      $('periodEnd').value=preview?exampleEnd:cutoff||b?.asOf||localDate();
      show('snapshot',active==='history'&&!preview);
      show('weekActions',active==='week');show('briefText',active==='week');
      show('historyFiles',!preview);show('supplierRows',active==='history');
      show('formula',active==='history');
      put('bookMode',preview?T('虛構示範 · 兩家工廠','Demo · two suppliers'):T('我的歷史 · ','My history · ')+history.length+T(' 筆紀錄',' records'));
      put('toggleBook',preview?T('切到我的歷史','My history'):T('查看虛構範例','Show demo'));
      put('switchBook',active==='history'?T('產生主管週報 →','Weekly brief →'):T('查看評分 →','Supplier scores →'));
      $('archiveVisit').disabled=!b||demo();
      put('snapshotHint',!b?T('請先整理筆記。','Analyze notes first.'):demo()?
        T('請從「新訪廠」建立自己的紀錄。','Start a new visit before saving.'):
        b.site+' · '+b.asOf+T('　待覆核 ','　Pending ')+Visit.summary(b).pending);
      $('saveBook').disabled=!history.length;
      refresh();
    }
    function refresh(){
      put('copyWeek',T('複製週報','Copy brief'));
      const end=$('periodEnd').value;
      $('supplierRows').replaceChildren();$('overview').replaceChildren();
      put('briefText','');weekText='';
      for(const id of ['downloadWeek','copyWeek'])$(id).disabled=true;
      if(!Visit.isDate(end)||!$('periodEnd').validity.valid){
        msg(T('請選有效截止日。','Select a valid end date.'));return;
      }
      msg('');
      if(preview)exampleEnd=end;else cutoff=end;
      const data=preview?example:history;
      const {totals:t,suppliers, start}=H.report(data,end);
      if(!suppliers.length){
        $('overview').append(make('p',T('此日期前沒有已存紀錄。請先記入訪廠結果或讀取歷史檔。','No saved visits by this date. Save a snapshot or load a history file.'),'tip'));
        return;
      }
      const cells=make('div','','stats');
      for(const [name,value] of [[T('累計訪廠','Visits'),t.visits],[T('逾期未結','Overdue'),t.overdue],
          [T('改善達成率','Completion'),pct(t.completion)],[T('準時評分','On time'),pct(t.score)]]){
        const box=make('div');box.append(make('b',String(value)),make('span',name));cells.append(box);
      }
      $('overview').append(cells,make('p',start+' – '+end+T('　本週新增訪廠 ','　Visits this week ')+t.newVisits+
        T(' 次、結案 ','  ·  Closed ')+t.closedWeek+T(' 件。僅統計已記入歷史的紀錄。','. Saved history only.'),'subtle'));
      if(active==='week'){
        weekText=(preview?T('【虛構範例】\n','[Synthetic example]\n'):'')+H.weekly(data,end,english());
        put('briefText',weekText);
        for(const id of ['downloadWeek','copyWeek'])$(id).disabled=false;
        return;
      }
      for(const row of suppliers){
        const box=make('article','','supplierRow');
        const line=make('div','','bar');
        line.append(make('strong',row.supplier),make('b',T('準時 ','On time ')+pct(row.score),'chip'));
        const body=make('p',T('已到期 ','Due ')+row.due+T('　完成 ','　Done ')+row.done+' ('+pct(row.completion)+')'+
          T('　準時 ','　On time ')+row.onTime+T('　逾期未結 ','　Overdue ')+row.overdue);
        const footer=make('p',T('最後追蹤 ','Last review ')+row.latestAsOf+'　'+word('pending')+' '+row.pending+
          T('　高優先未結 ','　High open ')+row.highOpen+(row.topCategory?T('　主要未結類別 ','　Top open topic ')+word(row.topCategory):''),'subtle');
        box.append(line,body,footer);
        const timeline=make('details');
        timeline.append(make('summary',T('歷次訪廠紀錄','Saved reviews')));
        for(const s of data.filter(s=>s.supplier===row.supplier&&s.asOf<=end).sort((a,b)=>b.asOf.localeCompare(a.asOf))){
          const m=H.report([s],s.asOf).totals;
          timeline.append(make('p',s.asOf+' / '+s.visitId+'　'+T('訪廠日 ','Visit ')+s.date+' · '+word('open')+' '+m.open+' · '+word('closed')+' '+m.closed+' · '+T('準時 ','On time ')+pct(m.score),'subtle'));
        }
        box.append(timeline);$('supplierRows').append(box);
      }
    }
    $('toggleBook').onclick=()=>{preview=!preview;prepareBook();};
    $('periodEnd').oninput=refresh;
    $('switchBook').onclick=()=>open(active==='history'?'week':'history');
    $('archiveVisit').onclick=()=>{
      if(!board()||demo()||preview)return;
      try{
        const value=H.capture(board(),$('supplier').value,$('visitId').value);
        const replacement=history.some(s=>s.supplier===value.supplier&&s.visitId===value.visitId&&s.asOf===value.asOf);
        if(replacement&&!confirm(T('這次訪廠在同一天已有紀錄。確定覆蓋？','Replace the saved review for this visit and date?')))return;
        history=H.upsert(history,value);
        unsaved=true;cutoff=value.asOf;prepareBook();
        put('snapshotHint',T('已記入，離開前請下載歷史 JSON。','Saved in this tab. Download history before leaving.'));
      }catch{
        msg(T('請填供應商和訪廠編號。編號限文字、數字、點、底線、連字號。同一編號的訪廠日須一致。','Check supplier and ID. Use letters, digits, dot, dash or underscore. An existing visit must keep its original date.'));
      }
    };
    $('saveBook').onclick=()=>{
      if(preview||!history.length)return;
      download(H.serialize(history),'visit-history.json','application/json');unsaved=false;
    };
    $('loadBook').onclick=()=>$('bookFile').click();
    $('bookFile').onchange=async()=>{
      const file=$('bookFile').files[0];$('bookFile').value='';
      if(!file||preview)return;
      try{
        if(file.size>2097152)throw Error();
        const next=H.restore(await file.text());
        if(!dialog.open || preview)return;
        if(history.length&&!confirm(T('確定以此檔案取代本分頁的整份歷史？','Replace all history in this tab with this file?')))return;
        history=next;unsaved=false;
        cutoff=history.map(s=>s.asOf).sort().at(-1)||localDate();prepareBook();
      }catch{msg(T('無效的歷史檔。請載入此工具匯出的歷史 JSON，上限 2 MiB。','Invalid history. Use an exported history JSON up to 2 MiB.'));}
    };
    $('downloadWeek').onclick=()=>{
      if(weekText)download('\uFEFF'+weekText,'weekly-'+$('periodEnd').value+'.txt','text/plain');
    };
    $('copyWeek').onclick=async()=>{
      if(!weekText)return;
      try{await navigator.clipboard.writeText(weekText);put('copyWeek',T('已複製','Copied'));}
      catch{msg(T('請選取週報文字手動複製。','Select the brief to copy manually.'));}
    };
    window.addEventListener('beforeunload',e=>{if(unsaved){e.preventDefault();e.returnValue=true;}});
    const initial=new URLSearchParams(location.search).get('tool');
    if(['photo','audio','history','week'].includes(initial))open(initial);
  }
  root.VisitTools={mount};
})(globalThis);
