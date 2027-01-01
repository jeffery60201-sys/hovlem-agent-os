// SPDX-License-Identifier: MIT
// Dedicated worker. The app transfers mono audio only after the requested model loads.
let pipe;
self.onmessage=async ({data})=>{
  try {
    if(data.type==='load'){
      const {pipeline,env}=await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.2/dist/transformers.min.js');
      env.allowLocalModels=false;
      env.backends.onnx.wasm.numThreads=1;
      env.backends.onnx.wasm.proxy=false;
      pipe=await pipeline('automatic-speech-recognition','onnx-community/whisper-tiny',{
        device:'wasm',dtype:'q8',
        progress_callback:p=>{
          if(p.status==='progress' && Number.isFinite(p.progress) && /\.onnx$/.test(p.file||''))
            self.postMessage({type:'progress',file:/encoder/.test(p.file)?1:2,percent:Math.round(p.progress)});
        }
      });
      self.postMessage({type:'ready'});
    }else if(data.type==='run' && pipe){
      const result=await pipe(data.pcm,{
        language:data.language==='en'?'english':'chinese',task:'transcribe',
        chunk_length_s:25,stride_length_s:4,return_timestamps:true
      });
      const text=Array.isArray(result.chunks)&&result.chunks.length?
        result.chunks.map(s=>s.text.trim()).filter(Boolean).join('\n'):result.text;
      self.postMessage({type:'text',text});
    }
  }catch{self.postMessage({type:'error'});}
};
