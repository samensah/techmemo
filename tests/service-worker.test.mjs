import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

test('worker modules load current code online and cached code only when offline',async()=>{
 const handlers={};let offline=false,cached='old worker';
 const cache={match:async()=>new Response(cached),put:async(_request,response)=>{cached=await response.text()}};
 runInNewContext(await readFile(new URL('../sw.js',import.meta.url),'utf8'),{URL,location:{origin:'https://example.com'},self:{addEventListener:(type,handler)=>{handlers[type]=handler}},caches:{open:async()=>cache},fetch:async()=>{if(offline)throw new Error('Offline');return new Response('current worker');}});
 const load=async()=>{let response;handlers.fetch({request:{method:'GET',url:'https://example.com/assets/whisper-worker.mjs?v=2'},respondWith:p=>{response=p}});return (await response).text()};
 assert.equal(await load(),'current worker');assert.equal(cached,'current worker');offline=true;assert.equal(await load(),'current worker');
});
