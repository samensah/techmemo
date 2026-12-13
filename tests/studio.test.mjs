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
  const file=String(path).includes('available_translations')?'catalog.json':String(path).includes('books.json')?(String(path).includes('eng_kjv')?'eng_kjv-books.json':'BSB-books.json'):String(path).startsWith('/api/bible/')?(String(path).includes('eng_kjv')?'eng_kjv-JHN-1.json':'BSB-JHN-1.json'):String(path).replace('assets/bible/','');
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
 const notesBeforeToggle=document.querySelector('#talk-notes').value;
 assert(document.querySelector('.sidebar-brand-row [data-action="toggle-left-pane"]'));
 assert(document.querySelector('.studio-topbar [data-action="new-talk"]'));
 assert.equal(document.querySelector('#bible-pane').parentElement,document.querySelector('.studio-main'));
 assert(!document.querySelector('.bible-pane-rail'));
 assert.equal(document.querySelector('.studio-topbar [data-action="new-talk"]').nextElementSibling.dataset.action,'toggle-bible-pane');
 assert.equal(document.querySelector('.bible-pane-toggle span').textContent,'Hide Bible');

 document.querySelector('[data-action="toggle-left-pane"]').click();
 assert(document.querySelector('.studio').classList.contains('left-pane-collapsed'));
 assert.equal(document.querySelector('.studio-topbar [data-action="toggle-left-pane"]').getAttribute('aria-expanded'),'false');
 document.querySelector('[data-action="toggle-left-pane"]').click();
 document.querySelector('[data-action="toggle-bible-pane"]').click();
 assert.equal(document.querySelector('#bible-pane').hidden,true);
 document.querySelector('[data-action="toggle-bible-pane"]').click();
 assert.equal(document.querySelector('#bible-pane').hidden,false);
 assert.equal(document.querySelector('#talk-notes').value,notesBeforeToggle);
 assert(!document.querySelector('.companion-heading'));
 const translationMenu=document.querySelector('[data-bible="translation"]');
 assert.equal(translationMenu.querySelectorAll('option').length,1);
 assert.equal(translationMenu.value,'eng_kjv');
 assert.equal(translationMenu.textContent,'KJAV - King James Version');
 const verseMenu=document.querySelector('[data-bible="verse"]');
 assert.equal(verseMenu.parentElement.parentElement,document.querySelector('[data-bible="book"]').parentElement.parentElement);
 assert.equal(verseMenu.parentElement.parentElement,document.querySelector('[data-bible="chapter"]').parentElement.parentElement);
 assert.equal(verseMenu.value,'1');assert.equal(verseMenu.querySelector('option').textContent,'1');
 verseMenu.querySelectorAll('option').forEach(option=>option.removeAttribute('selected'));
 verseMenu.querySelector('[value="3"]').setAttribute('selected','');verseMenu.dispatchEvent(new window.Event('change',{bubbles:true}));
 assert(document.querySelector('[data-verse="3"]').classList.contains('selected'));
 assert.equal(document.querySelector('[data-bible="verse"] option[selected]').value,'3');
 assert.equal(document.querySelector('#talk-notes').value,notesBeforeToggle);
 document.querySelector('[data-action="sync"]').click();await until(()=>!!releaseSync);
 const edited=document.querySelector('#talk-notes');edited.value='New notes typed during a pending upload.';edited.dispatchEvent(new window.Event('input',{bubbles:true}));releaseSync();
 await until(()=>document.querySelector('[data-action="sync"]')?.disabled===false);
 assert.equal(document.querySelector('#talk-notes').value,'New notes typed during a pending upload.');
 const saved=await device.get('talks',records[0].id);assert.equal(saved.notes,edited.value);assert.equal(saved.dirty,true);
 // Recording controls must pause capture, resume the same session, and save once.
 window.isSecureContext=true;
 const track={stop(){},addEventListener(){}};
 navigator.mediaDevices={getUserMedia:async()=>({getTracks:()=>[track],getAudioTracks:()=>[track]})};
 let recorder;
 class Recorder{
  static isTypeSupported(){return true}
  constructor(){recorder=this;this.state='inactive';this.mimeType='audio/webm'}
  start(){this.state='recording'}
  pause(){this.state='paused'}
  resume(){this.state='recording'}
  stop(){this.state='inactive';this.ondataavailable({data:new Blob(['before pause and after resume'])});setImmediate(()=>this.onstop())}
 }
 window.MediaRecorder=globalThis.MediaRecorder=Recorder;
 document.querySelector('[data-action="start-record"]').click();
 await until(()=>!!document.querySelector('[aria-label="Pause recording"]'));
 document.querySelector('[data-action="pause"]').click();
 assert.equal(recorder.state,'paused');
 assert.equal(document.querySelector('#capture-status').textContent,'Paused');
 assert.equal(document.querySelector('[data-action="pause"]').textContent,'Resume');
 document.querySelector('[data-action="pause"]').click();
 assert.equal(recorder.state,'recording');
 assert.equal(document.querySelector('[data-action="pause"]').textContent,'Pause');
 document.querySelector('[data-action="stop"]').click();
 await until(()=>!!document.querySelector('[data-recording-play]')&&document.querySelector('[data-action="start-record"]')?.disabled===false);
 assert.equal(await (await device.get('kv',`audio:${records[0].id}`)).text(),'before pause and after resume');

 // Multiple recordings remain separate and deleting one preserves notes and other audio.
 assert.equal(document.querySelector('#talk-notes').getAttribute('placeholder'),null);
 assert(!document.querySelector('[data-action="timestamp"]'));
 assert(!document.querySelector('.recording-advice'));
 assert(!document.body.textContent.includes('Recording ready'));
 document.querySelector('[data-action="start-record"]').click();
 await until(()=>!!document.querySelector('[data-action="stop"]'));
 document.querySelector('[data-action="stop"]').click();
 await until(()=>document.querySelectorAll('.recording-row').length===2);
 const withRecordings=await device.get('talks',records[0].id);
 assert.equal(withRecordings.recordings.length,2);
 assert.notEqual(withRecordings.recordings[0].id,withRecordings.recordings[1].id);
 for(const r of withRecordings.recordings)assert.equal(await (await device.get('kv',`audio:${r.id}`)).text(),'before pause and after resume');
 const originalFetch=globalThis.fetch;let syncedFields;
 globalThis.fetch=async(path,options={})=>{if(String(path).startsWith('/api/recordings/')&&options.method==='PUT'){syncedFields=JSON.parse(options.body);return new Response(JSON.stringify({recording:{...syncedFields,revision:1}}));}throw new Error(`Unexpected network request with device audio: ${path}`);};
 document.querySelector('[data-action="sync"]').click();
 await until(()=>!!syncedFields&&document.querySelector('[data-action="sync"]')?.disabled===false);
 assert.equal(syncedFields.recordings,undefined);assert.equal(syncedFields.hasLocalAudio,undefined);
 for(const r of withRecordings.recordings)assert(await device.get('kv',`audio:${r.id}`));
 globalThis.fetch=originalFetch;
 const recordingName=document.querySelectorAll('[data-recording-name]')[1];
 recordingName.value='Closing prayer';recordingName.dispatchEvent(new window.Event('input',{bubbles:true}));
 await until(()=>document.querySelector('#device-save').textContent==='Kept on this device');
 document.querySelector('[data-tab="transcript"]').click();
 assert.equal(document.querySelectorAll('[data-select-recording]:checked').length,2);
 assert.equal(document.querySelector('[data-action="transcribe"]').disabled,false);
 assert.equal(document.querySelector('[data-recording-name="'+withRecordings.recordings[1].id+'"]').value,'Closing prayer');
 assert(!document.querySelector('.transcription-selection'));
 assert(document.querySelector('.talk-recordings [data-action="transcribe"]'));
 assert(!document.querySelector('.editor-body [data-action="transcribe"]'));
 assert(!document.querySelector('.editor-body input[type="checkbox"]'));
 for(const id of withRecordings.recordings.map(r=>r.id)){const box=document.querySelector(`[data-select-recording="${id}"]`);box.checked=false;box.dispatchEvent(new window.Event('change',{bubbles:true}));}
 assert.equal(document.querySelector('[data-action="transcribe"]').disabled,true);
 const oneAudio=document.querySelector('[data-select-recording]');oneAudio.checked=true;oneAudio.dispatchEvent(new window.Event('change',{bubbles:true}));
 assert.equal(document.querySelector('[data-action="transcribe"]').disabled,false);
 // Exercise the actual Transcribe action with a local worker and decoder only.
 globalThis.OfflineAudioContext=class{async decodeAudioData(){return {sampleRate:16000,length:2,numberOfChannels:1,getChannelData:()=>new Float32Array([.1,.2])}}};
 let localWorkerCalls=0,workerText='An on-device transcript';
 globalThis.Worker=class{postMessage(message){localWorkerCalls++;assert(message.samples instanceof Float32Array);setImmediate(()=>this.onmessage({data:{protocol:'whisper-local-v2',type:'complete',result:{text:workerText,chunks:workerText?[{text:workerText,timestamp:[0,1]}]:[]}}}));}terminate(){}};
 const beforeTranscriptionFetch=globalThis.fetch;
 globalThis.fetch=async()=>{assert.fail('On-device transcription must not send a network request');};
 document.querySelector('[data-action="transcribe"]').click();
 await until(()=>document.querySelector('#talk-transcript')?.value==='Recording 1\n\nAn on-device transcript'&&!document.querySelector('[data-action="transcribe"]').disabled);
 assert.equal(localWorkerCalls,1);
 assert.equal((await device.get('talks',records[0].id)).segments[0].recording_id,withRecordings.recordings[0].id);
 assert(!document.body.textContent.includes('Transcript timestamps'));
 workerText='Another transcription';
 globalThis.confirm=()=>assert.fail('Appending a transcript must not ask to replace existing text');
 document.querySelector('[data-action="transcribe"]').click();
 const appendedTranscript='Recording 1\n\nAn on-device transcript\n\nRecording 1\n\nAnother transcription';
 await until(()=>document.querySelector('#talk-transcript')?.value===appendedTranscript&&!document.querySelector('[data-action="transcribe"]').disabled);
 assert.equal((await device.get('talks',records[0].id)).transcript,appendedTranscript);
 workerText='';globalThis.confirm=()=>true;
 document.querySelector('[data-action="transcribe"]').click();
 await until(()=>document.querySelector('#transcription-progress').textContent.includes('No speech was recognized')&&!document.querySelector('[data-action="transcribe"]').disabled);
 assert.equal(document.querySelector('#talk-transcript').value,appendedTranscript);
 assert.equal((await device.get('talks',records[0].id)).transcript,appendedTranscript);
 globalThis.fetch=beforeTranscriptionFetch;
 document.querySelector('[data-tab="notes"]').click();
 assert.equal((await device.get('talks',records[0].id)).recordings[1].name,'Closing prayer');
 const secondId=withRecordings.recordings[1].id;
 globalThis.confirm=()=>true;
 const firstRecording=document.querySelector(`[data-select-recording="${withRecordings.recordings[0].id}"]`);firstRecording.checked=false;firstRecording.dispatchEvent(new window.Event('change',{bubbles:true}));
 const selectRecording=document.querySelector(`[data-select-recording="${secondId}"]`);selectRecording.checked=true;selectRecording.dispatchEvent(new window.Event('change',{bubbles:true}));
 document.querySelector('[data-action="delete-recordings"]').click();
 await until(()=>document.querySelectorAll('.recording-row').length===1);
 assert.equal(await device.get('kv',`audio:${secondId}`),undefined);
 assert.equal((await device.get('talks',records[0].id)).notes,'New notes typed during a pending upload.');
 assert(await device.get('kv',`audio:${records[0].id}`));

 // Library rows sort by modification time and keep archive/label choices in storage.
 const older={...records[0],id:'older-talk',title:'Older talk',updated_at:'2020-01-01T00:00:00Z',revision:undefined};
 await device.put('talks',older);
 location.hash='library';
 await until(()=>!!document.querySelector('.talk-table'));
 // Re-enter the library after creating another talk to refresh its device list.
 document.querySelector('[data-action="new-talk"]').click();
 await until(()=>!!document.querySelector('#talk-notes'));
 location.hash='library';await until(()=>document.querySelectorAll('[data-talk]').length===3);
 assert(!document.querySelector('.welcome'));
 assert(!document.querySelector('#studio-navigation [data-route="record"]'));
 assert.equal(document.querySelectorAll('[data-action="import"]').length,1);
 assert.equal(document.querySelectorAll('[data-talk]')[2].textContent,'Older talk');
 document.querySelector('[data-action="sort-modified"]').click();
 assert.equal(document.querySelector('[data-talk]').textContent,'Older talk');
 const choose=id=>{const box=document.querySelector(`[data-select-talk="${id}"]`);box.checked=true;box.dispatchEvent(new window.Event('change',{bubbles:true}));};
 choose('older-talk');
 document.querySelector('#dialog').showModal=()=>{};
 document.querySelector('[data-action="bulk-label"]').click();
 assert.equal(document.querySelector('#tag-menu').hidden,false);
 document.querySelector('[data-action="bulk-create-tag"]').click();
 assert.equal(document.querySelector('#dialog h2').textContent,'Create new tag');
 assert.equal(document.querySelector('.tag-custom-color span').textContent,'+');
 document.querySelector('[name="label-name"]').value='Sunday';
 assert.equal(document.querySelectorAll('[data-tag-color]').length,8);
 document.querySelector('[aria-label="Blue"]').click();
 assert.equal(document.querySelector('[name="label-color"]').value,'#528ed3');
 assert.equal(document.querySelector('[aria-label="Blue"]').getAttribute('aria-pressed'),'true');
 const customColor=document.querySelector('[name="custom-label-color"]');customColor.value='#123456';customColor.dispatchEvent(new window.Event('input',{bubbles:true}));
 assert.equal(document.querySelector('[aria-label="Blue"]').getAttribute('aria-pressed'),'false');
 document.querySelector('#label-form').dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));
 await until(()=>!!document.querySelector('.talk-label[title="Sunday"]'));
 document.querySelector('[data-action="bulk-label"]').click();
 assert.equal(document.querySelector('[data-action="bulk-tag-0"]').textContent,'Sunday');
 document.querySelector('[data-action="bulk-tag-0"]').click();
 await until(()=>document.querySelector('#tag-menu').hidden);
 assert.equal((await device.get('kv','library-meta:studio-alice'))['older-talk'].labels[0].color,'#123456');
 document.querySelector('[data-action="bulk-archive"]').click();
 await until(()=>!document.querySelector('[data-talk="older-talk"]'));
 assert.equal((await device.get('kv','library-meta:studio-alice'))['older-talk'].archived,true);
 document.querySelector('[data-action="toggle-archive"]').click();
 assert.equal(document.querySelector('[data-talk]').textContent,'Older talk');
 choose('older-talk');document.querySelector('[data-action="bulk-archive"]').click();
 await until(()=>!document.querySelector('[data-talk]'));
 document.querySelector('[data-action="toggle-archive"]').click();
 choose('older-talk');
 globalThis.confirm=()=>true;
 document.querySelector('[data-action="bulk-delete"]').click();
 await until(()=>!document.querySelector('[data-talk="older-talk"]'));
 assert.equal(await device.get('talks','older-talk'),undefined);

});
