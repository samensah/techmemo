import {transcribeAudio,WHISPER_PROTOCOL,audioSignal} from './whisper-inference.mjs';
let transcriber;
let runtime;
const send=message=>self.postMessage({protocol:WHISPER_PROTOCOL,...message});
self.onmessage=async({data})=>{
 try{
  if(data.protocol!==WHISPER_PROTOCOL)throw new Error('The app and Whisper worker versions differ. Reload the app before retrying.');
  const signal=audioSignal(data.samples);
  send({type:'progress',text:`Whisper received ${signal.seconds.toFixed(1)} seconds of audio on this device.`});
  if(!runtime){
   // Load inside the handler so import failures reach the UI as useful errors.
   const runtimeURL=new URL('./whisper/transformers.min.js',import.meta.url);
   const response=await fetch(runtimeURL,{cache:'reload'});
   if(!response.ok)throw new Error(`Whisper runtime is missing from this app version (HTTP ${response.status}). Update the app deployment, or run npm run build before opening a local preview.`);
   runtime=await import('./whisper/transformers.min.js');
   runtime.env.allowLocalModels=false;
   runtime.env.useBrowserCache=true;
   runtime.env.backends.onnx.wasm.wasmPaths=new URL('./whisper/',import.meta.url).href;
   runtime.env.backends.onnx.wasm.numThreads=1;
   runtime.env.backends.onnx.wasm.proxy=false;
  }
  if(!transcriber){
   send({type:'progress',text:'Downloading English Whisper model for this device…'});
   transcriber=await runtime.pipeline('automatic-speech-recognition','Xenova/whisper-tiny.en',{device:'wasm',dtype:'q8',progress_callback:p=>{if(p.status==='progress')send({type:'progress',text:`Downloading Whisper: ${p.file} ${Math.round(p.progress||0)}%`});}});
  }
  send({type:'progress',text:'Transcribing on this device…'});
  const result=await transcribeAudio(transcriber,data.samples,text=>send({type:'progress',text}));
  send({type:'complete',result});
 }catch(error){transcriber=null;send({type:'error',message:`On-device Whisper failed: ${error.message||'Check available memory and the model download connection, then retry.'}`});}
};
