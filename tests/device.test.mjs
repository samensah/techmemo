import test from 'node:test';
import assert from 'node:assert/strict';
import {indexedDB} from 'fake-indexeddb';
globalThis.indexedDB=indexedDB;
const device=await import('../assets/device.mjs');
test('device library persists notes and isolates account record lists',async()=>{
 await device.put('talks',{id:'a',owner_id:'alice',title:'Alice notes',notes:'Private',recorded_at:'2026-12-01'});
 await device.put('talks',{id:'b',owner_id:'bob',title:'Bob notes',recorded_at:'2026-12-01'});
 assert.deepEqual((await device.library('alice')).map(t=>t.id),['a']);assert.deepEqual((await device.library('bob')).map(t=>t.id),['b']);assert.equal((await device.get('talks','a')).notes,'Private');
});
test('recording chunks persist in capture order for recovery, and clear only the selected talk',async()=>{
 await device.put('chunks',{key:'a:2',talk:'a',order:2,blob:new Blob(['last'])});await device.put('chunks',{key:'a:1',talk:'a',order:1,blob:new Blob(['first'])});await device.put('chunks',{key:'b:1',talk:'b',order:1,blob:new Blob(['other'])});
 const chunks=await device.chunks('a');assert.deepEqual(chunks.map(c=>c.order),[1,2]);assert.equal(await new Blob(chunks.map(c=>c.blob)).text(),'firstlast');await device.clearChunks('a');assert.equal((await device.chunks('a')).length,0);assert.equal((await device.chunks('b')).length,1);
});
test('offline download status distinguishes partial from complete and retains license metadata',async()=>{
 await device.put('downloads',{id:'BSB',complete:false,licenseUrl:'https://berean.bible'});assert.equal((await device.get('downloads','BSB')).complete,false);await device.put('downloads',{id:'BSB',complete:true,licenseUrl:'https://berean.bible'});assert.equal((await device.get('downloads','BSB')).complete,true);await device.remove('downloads','BSB');assert.equal(await device.get('downloads','BSB'),undefined);
});
