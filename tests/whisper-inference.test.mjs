import test from 'node:test';
import assert from 'node:assert/strict';
import {transcribeAudio,recognizedText} from '../assets/whisper-inference.mjs';

test('short speech runs without chunking and retries empty timestamp output as plain text',async()=>{
 const calls=[],progress=[];
 const result=await transcribeAudio(async(samples,options)=>{calls.push(options);assert.equal(samples.length,48000);return options.return_timestamps?{text:'',chunks:[]}:{text:'A short prayer.'};},new Float32Array(48000).fill(.1),text=>progress.push(text));
 assert.equal(result.text,'A short prayer.');assert.equal(calls.length,2);assert.equal(calls[0].chunk_length_s,0);assert.equal(calls[1].return_timestamps,false);assert(progress.length);
});
test('long speech retains overlapping chunks and recognized timestamps',async()=>{
 const result=await transcribeAudio(async(_samples,options)=>{assert.equal(options.chunk_length_s,30);assert.equal(options.stride_length_s,5);return {text:'Sermon words',chunks:[{text:'Sermon words',timestamp:[0,2]}]};},new Float32Array(16000*31).fill(.1));
 assert.equal(result.chunks.length,1);
});
test('speech is extracted from segments or array results, and genuinely empty output is rejected',async()=>{
 assert.equal(recognizedText([{text:'First'},{text:'Second'}]),'First Second');
 assert.equal(recognizedText({chunks:[{text:'A prayer.'}]}),'A prayer.');
 await assert.rejects(transcribeAudio(async()=>({text:'',chunks:[]}),new Float32Array(48000).fill(.1)),/did not recognize any speech/);
});

test('silent decoded samples never reach model inference',async()=>{
 let called=false;
 await assert.rejects(transcribeAudio(async()=>{called=true},new Float32Array(48000)),/decoder produced silent samples/);
 assert.equal(called,false);
});
