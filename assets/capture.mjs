import * as device from './device.mjs';
export class AudioCapture{
 constructor({onTick,onFinish,onError,onSettled=()=>{}}){this.onSettled=onSettled;this.onTick=onTick;this.onFinish=onFinish;this.onError=onError;this.elapsed=0;this.finishing=false;this.requesting=false;this.queue=Promise.resolve();}
 get busy(){return this.requesting||this.finishing||this.active;}
 get active(){return this.recorder&&this.recorder.state!=='inactive';}
 async start(talk,storageId=talk.id){
  if(this.busy)throw new Error('Finish saving the current recording first.');
  if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)throw new Error('Recording needs HTTPS and a browser with microphone support. You can import an audio file instead.');
  this.requesting=true;let stream;try{stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}});}catch(error){this.requesting=false;throw error;}
  this.talk=talk;this.storageId=storageId;this.order=0;this.elapsed=0;this.stream=stream;
  const mime=['audio/webm;codecs=opus','audio/mp4','audio/ogg;codecs=opus'].find(t=>MediaRecorder.isTypeSupported(t));
  try{this.recorder=new MediaRecorder(stream,{...(mime?{mimeType:mime}:{}),audioBitsPerSecond:64000});}catch(error){this.requesting=false;stream.getTracks().forEach(t=>t.stop());throw error;}
  this.mime=this.recorder.mimeType;
  this.recorder.ondataavailable=e=>{if(e.data.size){const order=this.order++;this.queue=this.queue.then(()=>device.put('chunks',{key:`${storageId}:${order}`,talk:storageId,order,blob:e.data})).catch(error=>{this.onError(error);this.stop();});}};
  this.recorder.onerror=()=>{this.onError(new Error('Microphone recording was interrupted. Saving available audio.'));this.stop();};
  this.recorder.onstop=async()=>{this.finishing=true;clearInterval(this.timer);const recordingTalk=this.talk,mime=this.mime,elapsed=this.elapsed;this.stream.getTracks().forEach(t=>t.stop());await this.queue.catch(()=>{});try{const pieces=await device.chunks(this.storageId);const blob=new Blob(pieces.map(c=>c.blob),{type:mime});if(!blob.size)throw new Error('No audio was captured. Your notes are kept.');await this.onFinish(blob,elapsed,recordingTalk);await device.clearChunks(this.storageId);}catch(e){this.onError(e)}finally{this.finishing=false;this.onSettled();}};

  stream.getAudioTracks().forEach(track=>track.addEventListener('ended',()=>{if(this.active){this.onError(new Error('The microphone stopped. Saving captured audio.'));this.stop();}}));
  this.last=Date.now();try{this.recorder.start(5000);}catch(error){this.requesting=false;stream.getTracks().forEach(t=>t.stop());throw error;}this.requesting=false;this.timer=setInterval(()=>{const now=Date.now();if(this.recorder.state==='recording')this.elapsed+=(now-this.last)/1000;this.last=now;this.onTick(this.elapsed,this.recorder.state)},500);
 }
 pause(){if(this.recorder?.state==='recording'){this.elapsed+=(Date.now()-this.last)/1000;this.last=Date.now();this.recorder.pause();}else if(this.recorder?.state==='paused'){this.last=Date.now();this.recorder.resume();}this.onTick(this.elapsed,this.recorder?.state);}
 stop(){if(this.active){if(this.recorder.state==='recording')this.elapsed+=(Date.now()-this.last)/1000;this.finishing=true;this.recorder.stop();}}
}
