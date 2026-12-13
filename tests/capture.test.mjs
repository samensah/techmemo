import test from 'node:test';
import assert from 'node:assert/strict';
import {indexedDB} from 'fake-indexeddb';
import {AudioCapture} from '../assets/capture.mjs';
import * as device from '../assets/device.mjs';
globalThis.indexedDB=indexedDB;
test('recording captures durable chunks, supports pause/resume and stops microphone after saving',async()=>{
 let stopped=false,finished;
 const track={stop(){stopped=true},addEventListener(){}};
 const stream={getTracks:()=>[track],getAudioTracks:()=>[track]};
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:{mediaDevices:{getUserMedia:async()=>stream}}});
 globalThis.window={isSecureContext:true,MediaRecorder:true};
 class Recorder{static isTypeSupported(){return true}constructor(){this.mimeType='audio/webm';this.state='inactive'}start(){this.state='recording'}pause(){this.state='paused'}resume(){this.state='recording'}stop(){this.state='inactive';setImmediate(()=>this.onstop())}}
 globalThis.MediaRecorder=Recorder;
 const capture=new AudioCapture({onTick(){},onError:assert.fail,onFinish:async blob=>{finished=await blob.text()}});
 await capture.start({id:'capture-test'},'capture-clip');
 capture.recorder.ondataavailable({data:new Blob(['audio-one'])});capture.recorder.ondataavailable({data:new Blob(['audio-two'])});
 await capture.queue;assert.equal((await device.chunks('capture-clip')).length,2);
 capture.pause();assert.equal(capture.recorder.state,'paused');capture.pause();assert.equal(capture.recorder.state,'recording');capture.stop();
 for(let i=0;i<50&&!finished;i++)await new Promise(resolve=>setTimeout(resolve,5));
 assert.equal(finished,'audio-oneaudio-two');assert(stopped);
 assert.equal((await device.chunks('capture-test')).length,0);
});
test('unsupported browsers get an import-friendly error instead of pretending to record',async()=>{
 globalThis.window={isSecureContext:false};
 const capture=new AudioCapture({onTick(){},onError(){},onFinish(){}});
 await assert.rejects(capture.start({id:'none'}),/import an audio file/);
});
