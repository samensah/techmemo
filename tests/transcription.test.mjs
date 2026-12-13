import test from 'node:test';
import assert from 'node:assert/strict';
import {DeviceTranscriber,decodeRecording} from '../assets/transcription.mjs';

test('selected recordings run sequentially in the worker with names and recording-specific timestamps',async()=>{
 const seen=[],messages=[];
 const worker={postMessage(message,transfer){seen.push(message.samples[0]);assert.equal(transfer[0],message.samples.buffer);queueMicrotask(()=>{this.onmessage({data:{protocol:'whisper-local-v2',type:'progress',text:'On-device progress'}});this.onmessage({data:{protocol:'whisper-local-v2',type:'complete',result:{text:` Text ${seen.length}`,chunks:[{text:'Words',timestamp:[1,2]}]}}});});},terminate(){}};
 const client=new DeviceTranscriber({createWorker:()=>worker,decode:async blob=>new Float32Array([Number(await blob.text())])});
 const recordings=[{id:'b',name:'Prayer'},{id:'a',name:'Sermon'}];
 const result=await client.transcribe(recordings,{getBlob:async id=>new Blob([id==='b'?'2':'1']),onProgress:text=>messages.push(text)});
 assert.deepEqual(seen,[2,1]);assert.match(result.text,/Prayer\n\nText 1\n\nSermon\n\nText 2/);
 assert.deepEqual(result.segments.map(s=>s.recording_id),['b','a']);assert(messages.includes('On-device progress'));assert.equal(client.running,false);
});

test('cancelling terminates the worker and allows a clean retry',async()=>{
 let sent,terminated=false;
 const worker={postMessage(){sent=true},terminate(){terminated=true}};
 const client=new DeviceTranscriber({createWorker:()=>worker,decode:async()=>new Float32Array([1])});
 const job=client.transcribe([{id:'one'}],{getBlob:async()=>new Blob(['audio'])});
 while(!sent)await new Promise(resolve=>setImmediate(resolve));
 client.cancel();await assert.rejects(job,{name:'AbortError'});assert(terminated);assert.equal(client.running,false);
 client.createWorker=()=>({postMessage(){queueMicrotask(()=>this.onmessage({data:{protocol:'whisper-local-v2',type:'complete',result:{text:'Retry'}}}));},terminate(){}});
 assert.equal((await client.transcribe([{id:'one'}],{getBlob:async()=>new Blob(['audio'])})).text,'Recording 1\n\nRetry');
});

test('missing audio and worker failures reject without requesting remote transcription',async()=>{
 let created=false;
 const client=new DeviceTranscriber({createWorker:()=>{created=true;return {}},decode:async()=>new Float32Array([1])});
 await assert.rejects(client.transcribe([{id:'one',name:'Prayer'}],{getBlob:async()=>null}),/Prayer is not saved on this device/);assert.equal(created,false);
 client.createWorker=()=>({postMessage(){queueMicrotask(()=>this.onerror({message:'Failed to resolve module specifier onnxruntime-web',filename:'https://example.com/assets/whisper-worker.mjs',lineno:1}));},terminate(){}});
 await assert.rejects(client.transcribe([{id:'one'}],{getBlob:async()=>new Blob(['audio'])}),/Failed to resolve module specifier onnxruntime-web.*whisper-worker.mjs:1/);
});

test('audio decoding requests 16 kHz mono PCM and averages stereo channels',async()=>{
 class Context{constructor(channels,length,rate){assert.equal(channels,1);assert.equal(rate,16000)}async decodeAudioData(bytes){assert(bytes instanceof ArrayBuffer);return {sampleRate:16000,length:2,numberOfChannels:2,getChannelData:c=>c?new Float32Array([1,0]):new Float32Array([-1,1])}}}
 assert.deepEqual(await decodeRecording(new Blob(['encoded']),Context),new Float32Array([0,.5]));
});

test('an empty model result cannot be saved as a title-only transcript',async()=>{
 const worker={postMessage(){queueMicrotask(()=>this.onmessage({data:{protocol:'whisper-local-v2',type:'complete',result:{text:'  ',chunks:[]}}}));},terminate(){}};
 const client=new DeviceTranscriber({createWorker:()=>worker,decode:async()=>new Float32Array([1])});
 await assert.rejects(client.transcribe([{id:'one',name:'Opening prayer'}],{getBlob:async()=>new Blob(['audio'])}),/No speech was recognized in Opening prayer/);
});

test('the selected recording PCM is transferred intact and an old worker is rejected',async()=>{
 const signal=new Float32Array([.25,-.5,.75]);let received;
 const worker={postMessage(message,transfer){received=structuredClone(message,{transfer});assert.equal(message.samples.byteLength,0);queueMicrotask(()=>this.onmessage({data:{type:'complete',result:{text:'Old response'}}}));},terminate(){}};
 const client=new DeviceTranscriber({createWorker:()=>worker,decode:async()=>signal});
 await assert.rejects(client.transcribe([{id:'selected'}],{getBlob:async id=>{assert.equal(id,'selected');return new Blob(['audio']);}}),/outdated Whisper worker/);
 assert.deepEqual([...received.samples],[.25,-.5,.75]);assert.equal(received.protocol,'whisper-local-v2');
});
