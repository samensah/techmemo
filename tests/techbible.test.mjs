import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRecordingsHandler,recordingFields} from '../lib/recordings.mjs';
import {createBibleHandler,biblePath} from '../lib/bible.mjs';
import {chapterText,chapterPaths,timeLabel,exportTalk} from '../assets/core.mjs';
const env={APP_URL:'https://techmemo-smoky.vercel.app',AUTH_SECRET:'x'.repeat(48),SUPABASE_URL:'https://example.supabase.co',SUPABASE_SECRET_KEY:'sb_secret_test',WHISPER_SERVICE_URL:'https://companion.example.com',WHISPER_SERVICE_TOKEN:'token-for-tests'};
const id='11111111-1111-4111-8111-111111111111';
const alice={id:'alice',name:'Alice',email:'alice@example.com'};
const fields={title:'Sunday sermon',speaker:'A speaker',notes:'My own reflections',transcript:'',duration:120,markers:[{id:'n1',at:30,text:'Return to this point'}],segments:[],recorded_at:'2026-12-01T10:00:00Z'};
const row={...fields,id,owner_id:'alice',revision:2,audio_path:'alice-private/recording',transcription_job:null};
async function request({user=alice,method='GET',query={},body={},origin=env.APP_URL,store=async()=>[row],exchange,config=env}={}){
 const headers={};const res={statusCode:200,setHeader(k,v){headers[k]=v},end(text){this.body=JSON.parse(text)}};
 await createRecordingsHandler({env:config,getSession:async()=>user,store,exchange})({method,query,body,headers:{origin}},res);return {status:res.statusCode,body:res.body,headers};
}
test('recordings require server identity and ownership filters on every read',async()=>{
 assert.equal((await request({user:null})).status,401);
 await request({store:async path=>{assert(path.includes('owner_id=eq.alice'));return [];}});
 const other=await request({user:{...alice,id:'bob'},query:{id,action:'audio'},store:async path=>{assert(path.includes('owner_id=eq.bob'));return [];}});
 assert.equal(other.status,404);
});
test('a new talk uses signed-in ownership and cannot inject audio or transcription paths',async()=>{
 let inserted;
 const result=await request({method:'PUT',query:{id},body:{...fields,owner_id:'bob',audio_path:'somebody-elses-audio',transcription_job:'forged'},store:async(path,options)=>{if(options?.method==='POST'){inserted=options.body;return [{...inserted,revision:0}];}return [];}});
 assert.equal(result.status,201);assert.equal(inserted.owner_id,'alice');assert.equal(inserted.audio_path,undefined);assert.equal(inserted.transcription_job,undefined);
});
test('notes and transcript writes protect revisions and validate timestamp metadata',async()=>{
 assert.equal((await request({method:'PUT',query:{id},body:{...fields,revision:1}})).status,409);
 const updated=await request({method:'PUT',query:{id},body:{...fields,revision:2},store:async(path,options)=>{if(options?.method==='PATCH'){assert(path.includes('revision=eq.2'));assert.equal(options.body.revision,3);return [{...row,...options.body}];}return [row];}});
 assert.equal(updated.status,200);assert.equal(updated.body.recording.notes,fields.notes);
 for(const malformed of [{...fields,title:''},{...fields,duration:-1},{...fields,markers:[{at:NaN,text:'bad'}]},{...fields,segments:[{start:4,end:2,text:'bad'}]}])assert.throws(()=>recordingFields(malformed));
});
test('upload signs an owner-derived private path, rejects bad formats and oversized audio',async()=>{
 let signedPath;
 const upload=await request({method:'POST',query:{id,action:'upload'},body:{mime:'audio/webm',size:100},store:async(path,options)=>{if(options?.method==='POST'){signedPath=path;return {url:'/object/upload/sign/techbible-audio/fixed?token=test'};}return [{...row,audio_path:null}];}});
 assert.equal(upload.status,200);assert(signedPath.includes(`/techbible-audio/`));assert(signedPath.endsWith(`/${id}/recording`));
 for(const body of [{mime:'text/html',size:100},{mime:'audio/webm',size:134217729}])assert.equal((await request({method:'POST',query:{id,action:'upload'},body,store:async()=>[{...row,audio_path:null}]})).status,400);
});
test('transcription handoff is authenticated and uses a server-created signed audio URL',async()=>{
 let jobBody,authorization;
 const started=await request({method:'POST',query:{id,action:'transcribe'},store:async(path,options)=>path.startsWith('storage/')?{signedURL:'/object/sign/techbible-audio/own?token=private'}:options?.method==='PATCH'?[row]:[row],exchange:async(url,options)=>{assert.equal(url,'https://companion.example.com/jobs');jobBody=JSON.parse(options.body);authorization=options.headers.Authorization;return {ok:true,json:async()=>({id})}}});
 assert.equal(started.status,202);assert.equal(jobBody.id,id);assert(jobBody.audio_url.startsWith(env.SUPABASE_URL));assert.equal(authorization,`Bearer ${env.WHISPER_SERVICE_TOKEN}`);assert(!JSON.stringify(started.body).includes('private'));
 const missing=await request({method:'POST',query:{id,action:'transcribe'},config:{...env,WHISPER_SERVICE_URL:''}});assert.equal(missing.status,503);
});
test('mutations reject foreign origins and deletion checks the running transcription job first',async()=>{
 assert.equal((await request({method:'DELETE',query:{id},origin:'https://evil.example'})).status,403);
 let deleted=false;
 const busy=await request({method:'DELETE',query:{id},store:async(_path,options)=>{if(options?.method==='DELETE')deleted=true;return [{...row,transcription_job:id}]},exchange:async()=>({ok:false,status:409})});
 assert.equal(busy.status,409);assert.equal(deleted,false);
});
test('Bible proxy validates paths and can read the configured complete mirror',async()=>{
 for(const path of ['../secret','BSB/../../.env','http://evil.example','c/anything.js'])assert.equal(biblePath(path),null);
 assert.equal(biblePath('BSB/JHN/1.json'),'BSB/JHN/1.json');
 const headers={};let text,status=200;const res={set statusCode(v){status=v},setHeader(k,v){headers[k]=v},end(v){text=v}};
 await createBibleHandler({env:{BIBLE_API_BASE_URL:'https://companion.example/bible/api'},exchange:async url=>{assert.equal(url,'https://companion.example/bible/api/BSB/JHN/1.json');return {ok:true,text:async()=>'{"chapter":{"number":1}}'};}})({method:'GET',query:{path:'BSB/JHN/1.json'}},res);
 assert.equal(status,200);assert.equal(headers['X-Bible-Source'],'mirror');assert.equal(JSON.parse(text).chapter.number,1);
});
test('actual Bible fixture parses authentic verses without footnote objects or invented text',async()=>{
 const fixture=JSON.parse(await readFile(new URL('../assets/bible/BSB-JHN-1.json',import.meta.url),'utf8'));
 const verses=chapterText(fixture.chapter);assert.equal(verses[0].text,'In the beginning was the Word, and the Word was with God, and the Word was God.');assert(!verses[4].text.includes('[object Object]'));
 assert.deepEqual(chapterPaths('T',[{id:'B',numberOfChapters:2,firstChapterNumber:1}]),['T/B/1.json','T/B/2.json']);
 assert.equal(timeLabel(3661),'1:01:01');assert(exportTalk({...row,transcript:'Verified transcript'}).includes('Verified transcript'));
});
