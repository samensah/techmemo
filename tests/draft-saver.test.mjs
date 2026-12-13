import test from 'node:test';
import assert from 'node:assert/strict';
import {createDraftSaver} from '../assets/draft-saver.mjs';
function fixture(){let next=0;const timers=new Map(),saved=[];const saver=createDraftSaver(talk=>{saved.push(structuredClone(talk));},{setTimer:callback=>{timers.set(++next,callback);return next},clearTimer:id=>timers.delete(id)});return {saver,timers,saved};}
test('typing a burst produces one save containing the latest note and recording name',async()=>{
 const {saver,timers,saved}=fixture(),talk={id:'one',notes:'',recordings:[{name:'Old name'}]};
 for(const notes of ['A','A note','A note written quickly']){talk.notes=notes;saver.schedule(talk);}
 talk.recordings[0].name='Closing prayer';saver.schedule(talk);
 assert.equal(saved.length,0);assert.equal(timers.size,1);
 await [...timers.values()][0]();
 assert.equal(saved.length,1);assert.equal(saved[0].notes,'A note written quickly');assert.equal(saved[0].recordings[0].name,'Closing prayer');assert.equal(saver.size,0);
});
test('navigation flush saves every pending talk immediately and cancels scheduled writes',async()=>{
 const {saver,timers,saved}=fixture();saver.schedule({id:'one',notes:'First'});saver.schedule({id:'two',notes:'Second'});
 await saver.flush();assert.equal(timers.size,0);assert.deepEqual(saved.map(t=>t.notes),['First','Second']);await saver.flush();assert.equal(saved.length,2);
});
test('an immediate structural save can cancel the redundant scheduled draft',async()=>{
 const {saver,timers,saved}=fixture();saver.schedule({id:'one',notes:'Captured by final recording save'});saver.cancel('one');await saver.flush();assert.equal(timers.size,0);assert.equal(saved.length,0);
});

test('continuous typing has a maximum unsaved interval of two seconds',async()=>{
 let clock=0,scheduled,delay,saved;
 const saver=createDraftSaver(talk=>{saved=structuredClone(talk)},{now:()=>clock,setTimer:(callback,ms)=>{scheduled=callback;delay=ms;return 1},clearTimer:()=>{}});
 const talk={id:'one',notes:'A'};saver.schedule(talk);assert.equal(delay,350);
 clock=1900;talk.notes='A continuous typing session';saver.schedule(talk);assert.equal(delay,100);
 clock=2000;scheduled();assert.equal(saved.notes,'A continuous typing session');
});
