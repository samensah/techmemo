import test from 'node:test';
import assert from 'node:assert/strict';
import {parseHTML} from 'linkedom';
import {indexedDB} from 'fake-indexeddb';
import {readFile} from 'node:fs/promises';

test('mobile-ready library opens real notes and preserves typing when navigating to Scripture',async()=>{
 const {window,document}=parseHTML('<html><body><div id="app"></div><div id="toast"></div><dialog id="dialog"></dialog><input id="audio-import" type="file"></body></html>');
 const create=document.createElement.bind(document);document.createElement=(name,...args)=>{const element=create(name,...args);if(name==='audio'){element.paused=true;element.pause=()=>{element.paused=true};element.play=async()=>{element.paused=false};}return element;};
 globalThis.window=window;globalThis.document=document;globalThis.indexedDB=indexedDB;
 let hash='';globalThis.location={get hash(){return hash},set hash(value){hash=value.startsWith('#')?value:'#'+value;setImmediate(()=>window.dispatchEvent(new window.Event('hashchange')))},assign(){},protocol:'https:'};
 globalThis.history={replaceState(_a,_b,value){hash=value.startsWith('#')?value:''}};
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:{onLine:true,serviceWorker:{register:async()=>{}},storage:{}}});
 globalThis.caches={open:async()=>({match:async()=>null,put:async()=>{},keys:async()=>[]})};
 let releaseSync;
 globalThis.fetch=async (path,options={})=>{
  if(String(path).startsWith('/api/recordings/')&&options.method==='PUT'){const sent=JSON.parse(options.body);return new Promise(resolve=>{releaseSync=()=>resolve(new Response(JSON.stringify({recording:{...sent,revision:0}})));});}
  if(path==='/api/auth/session')return new Response(JSON.stringify({user:{id:'studio-alice',name:'Alice Adams',email:'alice@example.com'}}));
  if(path==='/api/config')return new Response('{}');
  if(path==='/api/recordings')return new Response('{"recordings":[]}');
  const file=String(path).includes('available_translations')?'catalog.json':String(path).includes('books.json')?'BSB-books.json':String(path).startsWith('/api/bible/')?'BSB-JHN-1.json':String(path).replace('assets/bible/','');
  return new Response(await readFile(new URL(`../assets/bible/${file}`,import.meta.url),'utf8'));
 };
 document.querySelector('#dialog').close=()=>{};
 await import('../assets/app.js');
 const until=async condition=>{for(let i=0;i<80&&!condition();i++)await new Promise(resolve=>setTimeout(resolve,5));assert(condition());};
 await until(()=>!!document.querySelector('.library-page'));
 assert.equal(document.querySelectorAll('.mobile-nav button').length,4);
 assert.match(document.body.textContent,/techBible/);assert(!document.body.textContent.includes('Northstar'));
 document.querySelector('[data-action="new-talk"]').click();
 await until(()=>!!document.querySelector('#talk-notes'));
 const field=document.querySelector('#talk-notes');field.value='A reflection written just before switching pages.';field.dispatchEvent(new window.Event('input',{bubbles:true}));
 document.querySelector('[data-route="bible"]').click();
 await until(()=>!!document.querySelector('.bible-page'));
 const device=await import('../assets/device.mjs');
 const records=await device.library('studio-alice');assert.equal(records.length,1);assert.equal(records[0].notes,field.value);
 assert.match(document.querySelector('.reader-content').textContent,/In the beginning was the Word/);
 location.hash=`talk/${records[0].id}`;await until(()=>!!document.querySelector('#talk-notes'));
 document.querySelector('[data-action="sync"]').click();await until(()=>!!releaseSync);
 const edited=document.querySelector('#talk-notes');edited.value='New notes typed during a pending upload.';edited.dispatchEvent(new window.Event('input',{bubbles:true}));releaseSync();
 await until(()=>document.querySelector('[data-action="sync"]')?.disabled===false);
 assert.equal(document.querySelector('#talk-notes').value,'New notes typed during a pending upload.');
 const saved=await device.get('talks',records[0].id);assert.equal(saved.notes,edited.value);assert.equal(saved.dirty,true);
});
