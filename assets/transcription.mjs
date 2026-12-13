import {recognizedText,WHISPER_PROTOCOL,audioSignal} from './whisper-inference.mjs';
// Audio is decoded here and sent only to a same-origin worker, never to a server.
export async function decodeRecording(blob,AudioContextClass=globalThis.OfflineAudioContext){
 if(!AudioContextClass)throw new Error('This browser cannot decode audio for on-device transcription.');
 const context=new AudioContextClass(1,1,16000);
 const decoded=await context.decodeAudioData(await blob.arrayBuffer());
 const mono=new Float32Array(decoded.length);
 for(let channel=0;channel<decoded.numberOfChannels;channel++){const samples=decoded.getChannelData(channel);for(let i=0;i<mono.length;i++)mono[i]+=samples[i]/decoded.numberOfChannels;}
 // decodeAudioData resamples to the OfflineAudioContext sample rate.
 if(decoded.sampleRate!==16000)throw new Error('This browser could not prepare 16 kHz audio.');
 if(!mono.length)throw new Error('The recording contains no audio.');
 return mono;
}
export class DeviceTranscriber{
 constructor({createWorker=()=>new Worker(new URL('./whisper-worker.mjs?v=2',import.meta.url),{type:'module'}),decode=decodeRecording}={}){this.createWorker=createWorker;this.decode=decode;this.worker=null;this.pending=null;this.running=false;this.cancelled=false;}
 cancel(){this.cancelled=true;this.worker?.terminate();this.worker=null;this.pending?.reject(new DOMException('Transcription cancelled.','AbortError'));this.pending=null;}
 async transcribe(recordings,{getBlob,onProgress=()=>{}}){
  if(this.running)throw new Error('Transcription is already running.');
  if(!recordings.length)throw new Error('Select at least one recording.');
  this.running=true;this.cancelled=false;
  const check=()=>{if(this.cancelled)throw new DOMException('Transcription cancelled.','AbortError');};
  const results=[];
  try{for(const [index,recording] of recordings.entries()){
   check();onProgress(`Preparing ${recording.name||`recording ${index+1}`} (${index+1}/${recordings.length})…`);
   const blob=await getBlob(recording.id);check();
   if(!blob)throw new Error(`${recording.name||'Recording'} is not saved on this device. Download it to this device first.`);
   const samples=await this.decode(blob);check();const signal=audioSignal(samples);onProgress(`Sending ${signal.seconds.toFixed(1)} seconds of decoded audio to on-device Whisper…`);
   if(!this.worker){this.worker=this.createWorker();this.worker.onerror=event=>{event?.preventDefault?.();const detail=event?.message||'The browser could not start the Whisper worker.';const source=event?.filename?` (${event.filename.split('/').pop()}${event.lineno?':'+event.lineno:''})`:'';this.pending?.reject(new Error(`On-device Whisper worker failed: ${detail}${source}`));this.pending=null;this.worker?.terminate();this.worker=null;};}
   const result=await new Promise((resolve,reject)=>{this.pending={resolve,reject};this.worker.onmessage=event=>{const message=event.data;if(message.protocol!==WHISPER_PROTOCOL){this.pending=null;this.worker?.terminate();this.worker=null;reject(new Error('An outdated Whisper worker responded. Reload the app to update it, then retry.'));return;}if(message.type==='progress')onProgress(message.text);else if(message.type==='complete'){this.pending=null;resolve(message.result);}else if(message.type==='error'){this.pending=null;this.worker?.terminate();this.worker=null;reject(new Error(message.message));}};this.worker.postMessage({protocol:WHISPER_PROTOCOL,samples},[samples.buffer]);});
   check();const text=recognizedText(result);if(!text)throw new Error(`No speech was recognized in ${recording.name||`recording ${index+1}`}. Your previous transcript is unchanged.`);results.push({id:recording.id,name:recording.name||`Recording ${index+1}`,text,segments:(result.chunks||[]).filter(c=>Number.isFinite(c.timestamp?.[0])).map(c=>({start:c.timestamp[0],end:c.timestamp[1]??c.timestamp[0],text:c.text,recording_id:recording.id}))});
  }return {text:results.map(r=>`${r.name}\n\n${r.text}`).join('\n\n'),segments:results.flatMap(r=>r.segments),recordings:results};
  }finally{this.pending=null;this.running=false;}
 }
}
