// SPDX-License-Identifier: MIT
// The microphone and the optional model are only activated by separate user gestures.
(function(root){
  'use strict';
  function usable(text, language){
    if(typeof text!=='string'||text.length>32000||!text.trim())return false;
    if(/(.{1,16})\1{6,}/u.test(text.replace(/\s+/g,'')))return false;
    return language==='zh'?/[\u3400-\u9fff]/.test(text):/[a-z]/i.test(text);
  }
  const byId=id=>document.getElementById(id);
  function mount({T,addNotes,exit,english}){
    const $=byId;
    let recorder,stream,blob,url,ticker,session=0,working=false,recording=false,loading=false;
    let worker,timeout,transcriptPending=false,recordingPending=false;
    const status=msg=>{$('audioStatus').textContent=msg;};
    function controls(){
      const busy=recording||working||loading;
      for(const id of ['pickAudio','pickTxt','startRec','addTranscript','speechLang','transcript','clearAudio'])$(id).disabled=busy;
      $('reviewAudio').disabled=busy||!$('transcript').value.trim();
      $('addTranscript').disabled=busy||!$('reviewAudio').checked||!$('transcript').value.trim();
      $('downloadAudio').hidden=!blob||recording;
      $('stopRec').disabled=!recording || !recorder;
      $('asr').disabled=busy||!blob;
      $('abortAsr').hidden=!working;
    }
    function killWorker(){
      clearTimeout(timeout);
      if(worker)worker.terminate();
      worker=null;working=false;controls();
    }
    function release(){
      clearInterval(ticker);
      if(stream)stream.getTracks().forEach(t=>t.stop());
      stream=null;
    }
    function stop(){
      if(recorder && recorder.state!=='inactive')recorder.stop();
      release();
    }
    function clear(){
      $('player').pause();
      $('player').removeAttribute('src');$('player').hidden=true;
      if(url)URL.revokeObjectURL(url);
      blob=null;url=null;recordingPending=false;
      $('reviewAudio').checked=false;
      $('transcript').value='';transcriptPending=false;
      status('');controls();
    }
    function selected(file,recorded=false){
      if(!file || !file.size || file.size>20*1024*1024){
        status(T('音檔為空或超過 20 MB。','Select a nonempty audio file up to 20 MB.'));return;
      }
      clear();
      blob=file;recordingPending=recorded;url=URL.createObjectURL(file);
      $('player').src=url;$('player').hidden=false;
      status(T('音檔已就緒。請選擇語言並確認是否載入模型。','Audio ready. Select the language before loading the model.'));
      controls();
    }
    const mayReplace=(includingAudio=true)=>(!$('transcript').value.trim()&&(!includingAudio||!recordingPending))||
      confirm(includingAudio?T('要清除目前的錄音與逐字稿嗎？','Clear the recording and transcript?'):
        T('要取代目前的逐字稿嗎？','Replace the current transcript?'));
    $('downloadAudio').onclick=()=>{
      if(!blob||!url)return;
      const a=document.createElement('a');a.href=url;
      const types={'audio/webm':'webm','audio/mp4':'m4a','video/mp4':'mp4','audio/x-m4a':'m4a',
        'audio/wav':'wav','audio/x-wav':'wav','audio/mpeg':'mp3','audio/ogg':'ogg'};
      a.download='visit-audio.'+(types[blob.type.split(';')[0]]||'audio');
      document.body.append(a);a.click();a.remove();recordingPending=false;
    };
    $('startRec').onclick=async()=>{
      if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){
        status(T('此環境不支援錄音。請用 HTTPS 開啟或選取音檔。','Use HTTPS in a supported browser, or select an audio file.'));return;
      }
      if(!mayReplace())return;
      const token=++session;
      recording=true;controls();status(T('等待麥克風授權…','Waiting for microphone access…'));
      try{
        const media=await navigator.mediaDevices.getUserMedia({audio:true,video:false});
        if(token!==session){media.getTracks().forEach(t=>t.stop());return;}
        stream=media;
        const parts=[],r=new MediaRecorder(stream);
        recorder=r;
        let failed=false;
        r.ondataavailable=e=>{if(e.data.size)parts.push(e.data);};
        r.onerror=()=>{failed=true;stop();};
        r.onstop=()=>{
          if(token!==session)return;
          release();recording=false;recorder=null;
          if(!failed&&parts.length)selected(new Blob(parts,{type:r.mimeType||parts[0].type}),true);
          else status(T('錄音中斷，請改用音檔。','Recording interrupted. Try importing a file.'));
          controls();
        };
        $('player').pause();
        r.start();
        const started=Date.now();
        const tick=()=>{
          const elapsed=Math.floor((Date.now()-started)/1000);
          status(T('錄音中 ','Recording ')+elapsed+' / 120 s');
          if(elapsed>=120)stop();
        };
        ticker=setInterval(tick,500);tick();controls();
      }catch{
        if(token!==session)return;
        release();recording=false;recorder=null;controls();
        status(T('無法使用麥克風，請確認授權或選擇音檔。','Microphone unavailable. Check permissions or choose a file.'));
      }
    };
    $('stopRec').onclick=stop;
    $('pickAudio').onclick=()=>$('audioFile').click();
    $('audioFile').onchange=()=>{
      const f=$('audioFile').files[0];$('audioFile').value='';
      if(f&&mayReplace())selected(f);
    };
    $('pickTxt').onclick=()=>$('txtFile').click();
    $('txtFile').onchange=async()=>{
      const f=$('txtFile').files[0];$('txtFile').value='';
      if(!f||!mayReplace())return;
      const token=++session;
      loading=true;controls();
      try{
        if(f.size>130000)throw Error();
        const raw=new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer());
        if(token!==session)return;
        const text=raw.replace(/\r\n?/g,'\n').trim();
        if(!text||text.length>32000||text.includes('\0'))throw Error();
        clear();$('transcript').value=text;transcriptPending=true;
        status(T('已載入逐字稿，加入前請逐行核對。','Transcript imported. Check each line before adding.'));
      }catch{status(T('請選擇有效的 UTF-8 純文字檔，最多 32,000 字。','Use a UTF-8 text file of at most 32,000 characters.'));}
      finally{loading=false;controls();}
    };
    async function decode(file){
      const ctx=new OfflineAudioContext(1,1,16000);
      const audio=await ctx.decodeAudioData(await file.arrayBuffer());
      if(audio.duration<0.25||audio.duration>121)throw Error('LENGTH');
      const out=new OfflineAudioContext(1,Math.ceil(audio.duration*16000),16000);
      const input=out.createBufferSource();input.buffer=audio;input.connect(out.destination);input.start();
      const result=await out.startRendering();
      const pcm=new Float32Array(result.getChannelData(0));
      if(!pcm.some(x=>Math.abs(x)>.002))throw Error('QUIET');
      return pcm;
    }
    $('asr').onclick=async()=>{
      if(!blob||working||!mayReplace(false))return;
      if(location.protocol==='file:'){
        status(T('瀏覽器轉寫需使用 HTTPS 或 localhost。也可匯入離線 TXT。','Use HTTPS or localhost for Whisper, or import an offline TXT file.'));return;
      }
      const token=++session;
      $('player').pause();$('reviewAudio').checked=false;working=true;controls();
      const failed=()=>{
        if(token!==session)return;
        killWorker();status(T('轉寫未完成。請檢查網路、可用記憶體或改匯入離線 TXT。','Transcription did not complete. Check connectivity or memory, or import a transcript.'));
      };
      status(T('解碼音訊…','Decoding audio…'));
      try{
        const pcm=await decode(blob);
        if(token!==session)return;
        const recognize=()=>{
          status(T('在此裝置轉寫中，請稍候…','Transcribing on this device…'));
          worker.postMessage({type:'run',pcm,language:$('speechLang').value},[pcm.buffer]);
        };
        const fresh=!worker;
        if(fresh)worker=new Worker('./asr-worker.js',{type:'module'});
        worker.onerror=failed;
        worker.onmessage=({data:m})=>{
          if(token!==session)return;
          if(m.type==='error')failed();
          else if(m.type==='ready')recognize();
          else if(m.type==='progress')status(T('下載模型檔 ','Model file ')+m.file+' · '+m.percent+'%');
          else if(m.type==='text'){
            clearTimeout(timeout);working=false;controls();
            if(!usable(m.text,$('speechLang').value)){status(T('無有效結果，請檢查語言或分段重錄。','No usable result. Check language or try shorter clips.'));return;}
            $('transcript').value=m.text.trim();transcriptPending=true;controls();
            status(T('已轉寫。請校對數字、人名與日期，每行只放一項。','Check names, numbers and dates. Keep one finding per line.'));
          }
        };
        timeout=setTimeout(failed,300000);
        if(fresh){
          status(T('首次下載模型，請保持連線…','Loading the model. Stay connected…'));
          worker.postMessage({type:'load'});
        }else recognize();
      }catch(e){
        if(token!==session)return;
        killWorker();
        status(e.message==='LENGTH'?T('請選擇 0.25 秒至 2 分鐘的音檔。','Choose 0.25–120 seconds.'):
          e.message==='QUIET'?T('未偵測到明顯聲音。','No audible signal.'):
          T('無法解碼音檔或啟動模型，請改用 WAV 或匯入 TXT。','Cannot decode audio or start the model. Try WAV or import text.'));
      }
    };
    $('abortAsr').onclick=()=>{session++;killWorker();status(T('已取消。','Cancelled.'));};
    $('transcript').oninput=()=>{transcriptPending=!!$('transcript').value.trim();$('reviewAudio').checked=false;controls();};
    $('reviewAudio').onchange=controls;
    $('addTranscript').onclick=()=>{
      try{addNotes($('transcript').value);clear();exit();}
      catch{status(T('每行須有觀察內容，上限 600 字，總共最多 50 行。','Enter observations up to 600 characters each and 50 lines total.'));}
    };
    $('clearAudio').onclick=()=>{if(mayReplace())clear();};
    function leave(){
      session++;const interrupted=recording||working||loading;
      stop();release();recorder=null;recording=false;loading=false;
      $('player').pause();killWorker();
      if(interrupted)status(T('作業已停止，未完成的錄音不保留。','Stopped. Unfinished recording discarded.'));
    }
    window.addEventListener('pagehide',leave);
    window.addEventListener('beforeunload',e=>{if(recording||recordingPending||transcriptPending){e.preventDefault();e.returnValue=true;}});
    controls();
    return {leave,open(){if(!blob&&!$('transcript').value)$('speechLang').value=english()?'en':'zh';}};
  }
  root.VisitSpeech={mount,usable};
})(globalThis);
