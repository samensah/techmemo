import test from 'node:test';
import assert from 'node:assert/strict';
import {parseHTML} from 'linkedom';
import {indexedDB} from 'fake-indexeddb';
import {readFile} from 'node:fs/promises';
import * as device from '../assets/device.mjs';
import {setupPin,clearTicket} from '../assets/device-lock.mjs';

test('guest mode opens a separate device library without using a signed-in or remembered profile',async()=>{
 globalThis.indexedDB=indexedDB;
 const tickets=new Map();globalThis.sessionStorage={getItem:k=>tickets.get(k),setItem:(k,v)=>tickets.set(k,v),removeItem:k=>tickets.delete(k)};
 const profile={id:'locked-alice',name:'Alice',email:'alice@example.com'};
 await setupPin(profile,'483921','483921');clearTicket(profile.id);
 await device.put('kv',{'guest-talk':{archived:true,labels:[{name:'Keep this tag',color:'#123456'}]}},'library-meta:device');
 await device.put('talks',{id:'guest-talk',owner_id:'device',title:'Guest sermon',speaker:'',notes:'',recorded_at:new Date().toISOString(),duration:0});
 await device.put('talks',{id:'private-talk',owner_id:profile.id,title:'Private sermon',speaker:'',notes:'Private notes',recorded_at:new Date().toISOString(),duration:0});
 const {window,document}=parseHTML('<html><body><div id="app"></div><div id="toast"></div><dialog id="dialog"></dialog><input id="audio-import"></body></html>');
 globalThis.window=window;globalThis.document=document;
 globalThis.location={hash:'#library',search:'?guest=1',protocol:'https:',assign(){}};globalThis.history={replaceState(){}};
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:{onLine:true,serviceWorker:{register:async()=>{}},storage:{}}});
 globalThis.caches={open:async()=>({match:async()=>null,put:async()=>{}})};
 let cloudWrites=0;
 globalThis.fetch=async(path,options={})=>{
  if(options.method==='POST')cloudWrites++;
  if(path==='/api/auth/session')assert.fail('Guest mode must not request an account session');
  if(path==='/api/recordings')return new Response('{"error":"Sign in"}',{status:401});
  if(path==='/api/config')return new Response('{}');
  const file=String(path).includes('available_translations')?'catalog.json':String(path);
  return new Response(await readFile(new URL(`../${file.startsWith('assets/')?file:`assets/bible/${file}`}`,import.meta.url),'utf8'));
 };
 await import('../assets/app.js');
 const until=async condition=>{for(let i=0;i<160&&!condition();i++)await new Promise(r=>setTimeout(r,5));assert(condition());};
 await until(()=>!!document.querySelector('.library-page'));
 assert(!document.querySelector('#unlock-pin'));assert(!document.body.textContent.includes('Private sermon'));
 assert(document.body.textContent.includes('Guest sermon'));assert.equal(cloudWrites,0);
 const meta=await device.get('kv','library-meta:device');assert.equal(meta['guest-talk'].archived,undefined);assert.equal(meta['guest-talk'].labels[0].name,'Keep this tag');
});
