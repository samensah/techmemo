import test from 'node:test';
import assert from 'node:assert/strict';
import {indexedDB} from 'fake-indexeddb';
import {bibleJson,downloadTranslation,deleteTranslation} from '../assets/scripture.mjs';
import * as device from '../assets/device.mjs';
globalThis.indexedDB=indexedDB;
const stored=new Map();
globalThis.caches={open:async()=>({match:async url=>stored.get(String(url))?.clone(),put:async(url,response)=>stored.set(String(url),response.clone()),keys:async()=>[...stored.keys()].map(url=>({url:`https://techbible.example${url}`})),delete:async request=>stored.delete(new URL(request.url).pathname)})};
const version={id:'TEST',name:'Test Bible',licenseUrl:'https://example.com/license'};
test('selected translations download every chapter and retain readable cache while offline',async()=>{
 let online=true,calls=0;
 globalThis.fetch=async url=>{calls++;if(!online)throw new Error('offline');return new Response(JSON.stringify(url.endsWith('books.json')?{books:[{id:'BOOK',numberOfChapters:3,firstChapterNumber:1}]}:{chapter:{number:Number(url.split('/').at(-1).split('.')[0]),content:[]}}));};
 const progress=[];await downloadTranslation(version,(n,total)=>progress.push([n,total]),new AbortController().signal);
 assert.equal((await device.get('downloads','TEST')).complete,true);assert.equal(progress.length,3);assert.equal(calls,4);
 online=false;assert.equal((await bibleJson('TEST/BOOK/2.json')).chapter.number,2);assert.equal(calls,4);
 await deleteTranslation('TEST');assert.equal(await device.get('downloads','TEST'),undefined);assert.equal(stored.size,0);
});
test('failed or cancelled downloads never claim the full translation is ready',async()=>{
 globalThis.fetch=async url=>{if(url.endsWith('books.json'))return new Response('{"books":[{"id":"B","numberOfChapters":2}]}');return new Response('unavailable',{status:503});};
 await assert.rejects(downloadTranslation({...version,id:'PARTIAL'},()=>{},new AbortController().signal));assert.equal((await device.get('downloads','PARTIAL')).complete,false);
 const controller=new AbortController();controller.abort();await assert.rejects(downloadTranslation({...version,id:'CANCELLED'},()=>{},controller.signal));assert.equal((await device.get('downloads','CANCELLED')).complete,false);
});
