import {createHash} from 'node:crypto';
import {readSession,sessionConfiguration} from './auth.mjs';
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(x);
const error=(status,message)=>Object.assign(new Error(message),{status});
const json=(res,status,value)=>{res.statusCode=status;res.setHeader('Content-Type','application/json');res.end(JSON.stringify(value));};
export function recordingFields(body){
 if(Buffer.byteLength(JSON.stringify(body))>2000000)throw error(413,'Talk notes are too large. Export a copy before shortening them.');
 if(typeof body.title!=='string'||!body.title.trim()||body.title.length>180||typeof body.speaker!=='string'||body.speaker.length>150||typeof body.notes!=='string'||body.notes.length>200000||typeof body.transcript!=='string'||body.transcript.length>300000||!Number.isFinite(body.duration)||body.duration<0||body.duration>86400||!Array.isArray(body.markers)||body.markers.length>2000)throw error(400,'Check the title, notes, duration and timestamps.');
 if(body.markers.some(m=>!m||typeof m.id!=='string'||m.id.length>100||!Number.isFinite(m.at)||m.at<0||typeof m.text!=='string'||m.text.length>10000))throw error(400,'Invalid note timestamp.');
 const segments=body.segments||[];if(!Array.isArray(segments)||segments.length>10000||segments.some(s=>!s||!Number.isFinite(s.start)||!Number.isFinite(s.end)||s.start<0||s.end<s.start||typeof s.text!=='string'||s.text.length>10000))throw error(400,'Invalid transcript timestamps');
 return {segments,title:body.title.trim(),speaker:body.speaker,notes:body.notes,transcript:body.transcript,duration:body.duration,markers:body.markers,updated_at:new Date().toISOString()};
}
export function cloudClient(env,exchange=fetch){
 if(!env.SUPABASE_URL||!env.SUPABASE_SECRET_KEY)return null;
 let origin;try{origin=new URL(env.SUPABASE_URL).origin}catch{return null}const key=env.SUPABASE_SECRET_KEY;
 if(!origin.startsWith('https:'))return null;
 return async(path,{method='GET',body,headers={}}={})=>{
  const auth={apikey:key,...(!key.startsWith('sb_secret_')?{Authorization:`Bearer ${key}`}:{})};
  const result=await exchange(`${origin}/${path}`,{method,headers:{...auth,'Content-Type':'application/json',Prefer:'return=representation',...headers},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(20000)});
  if(!result.ok)throw error(result.status===409?409:503,'Cloud storage is unavailable. Check the techBible migration and server settings.');
  return result.status===204?null:result.json();
 };
}
export function createRecordingsHandler({env=process.env,exchange=fetch,store=cloudClient(env,exchange),getSession=req=>readSession(req,env)}={}){
 return async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  try{
   const user=await getSession(req);if(!user)throw error(401,'Please sign in to sync your library.');
   const action=req.query?.action,id=req.query?.id;
   if(!store)throw error(503,'Cloud library needs the techBible database migration and SUPABASE_SECRET_KEY. Your recording remains on this device.');
   if(!['GET','POST','PUT','DELETE'].includes(req.method))throw error(405,'Method not allowed');
   if(req.method!=='GET'&&req.headers.origin!==sessionConfiguration(env)?.origin)throw error(403,'Invalid origin');
   const body=typeof req.body==='string'?JSON.parse(req.body):req.body||{};
   const own=`owner_id=eq.${encodeURIComponent(user.id)}`;
   if(!id&&req.method==='GET')return json(res,200,{recordings:await store(`rest/v1/tb_recordings?${own}&order=recorded_at.desc&limit=200`),whisperConfigured:!!(env.WHISPER_SERVICE_URL&&env.WHISPER_SERVICE_TOKEN),bibleMirrored:!!env.BIBLE_API_BASE_URL});
   if(!uuid(id))throw error(400,'Invalid recording ID');
   const selector=`id=eq.${id}&${own}`;
   const rows=await store(`rest/v1/tb_recordings?${selector}`),row=rows[0];
   if(!row){
    if(req.method!=='PUT'||action)throw error(404,'Recording not found');
    const record={id,owner_id:user.id,...recordingFields(body)};
    if(!Number.isFinite(Date.parse(body.recorded_at)))throw error(400,'Invalid recording date');
    record.recorded_at=body.recorded_at;
    const created=await store('rest/v1/tb_recordings',{method:'POST',body:record});return json(res,201,{recording:created[0]});
   }
   if(req.method==='PUT'&&!action){
    if(body.revision!==row.revision)throw error(409,'This talk changed on another device. Download your notes before reloading cloud changes.');
    const updated=await store(`rest/v1/tb_recordings?${selector}&revision=eq.${row.revision}`,{method:'PATCH',body:{...recordingFields(body),revision:row.revision+1}});
    if(!updated.length)throw error(409,'Another device saved first. Your local notes are kept.');
    return json(res,200,{recording:updated[0]});
   }
   const bucket='techbible-audio',path=`${createHash('sha256').update(user.id).digest('hex')}/${id}/recording`;
   if(action==='upload'&&req.method==='POST'){
    if(row.audio_path)throw error(409,'Cloud audio already exists for this talk.');
    if(!['audio/webm','audio/mp4','audio/mpeg','audio/wav','audio/x-wav','audio/ogg','audio/aac','audio/flac'].includes(body.mime)||!Number.isInteger(body.size)||body.size<1||body.size>134217728)throw error(400,'Choose an audio file of up to 128 MB.');
    const signed=await store(`storage/v1/object/upload/sign/${bucket}/${path}`,{method:'POST',body:{}});
    return json(res,200,{url:`${env.SUPABASE_URL.replace(/\/$/,'')}/storage/v1${signed.url}`,path});
   }
   if(action==='uploaded'&&req.method==='POST'){
    // Verify the object exists before recording its fixed, owner-derived path.
    await store(`storage/v1/object/info/${bucket}/${path}`);
    const updated=await store(`rest/v1/tb_recordings?${selector}`,{method:'PATCH',body:{audio_path:path,audio_mime:body.mime||'audio/webm'}});return json(res,200,{recording:updated[0]});
   }
   if(action==='audio'&&req.method==='GET'){
    if(!row.audio_path)throw error(404,'No cloud audio for this talk');
    const signed=await store(`storage/v1/object/sign/${bucket}/${row.audio_path}`,{method:'POST',body:{expiresIn:3600}});
    return json(res,200,{url:`${env.SUPABASE_URL.replace(/\/$/,'')}/storage/v1${signed.signedURL}`});
   }
   if(action==='transcribe'&&req.method==='POST'){
    if(!env.WHISPER_SERVICE_URL||!env.WHISPER_SERVICE_TOKEN)throw error(503,'Local Whisper is not connected yet. Configure your companion service in Settings.');
    if(!row.audio_path)throw error(400,'Sync the recording audio before transcribing.');
    const signed=await store(`storage/v1/object/sign/${bucket}/${row.audio_path}`,{method:'POST',body:{expiresIn:3600}});
    const result=await exchange(`${env.WHISPER_SERVICE_URL.replace(/\/$/,'')}/jobs`,{method:'POST',headers:{Authorization:`Bearer ${env.WHISPER_SERVICE_TOKEN}`,'Content-Type':'application/json'},body:JSON.stringify({id,audio_url:`${env.SUPABASE_URL.replace(/\/$/,'')}/storage/v1${signed.signedURL}`}),signal:AbortSignal.timeout(15000)});
    if(!result.ok)throw error(502,'Whisper could not start. Your recording is saved.');
    const job=await result.json();if(job.id!==id)throw error(502,'Invalid Whisper job response');
    await store(`rest/v1/tb_recordings?${selector}`,{method:'PATCH',body:{transcription_job:id}});return json(res,202,{jobId:id});
   }
   if(action==='job'&&req.method==='GET'){
    if(!row.transcription_job||!env.WHISPER_SERVICE_URL||!env.WHISPER_SERVICE_TOKEN)throw error(404,'No transcription job');
    const result=await exchange(`${env.WHISPER_SERVICE_URL.replace(/\/$/,'')}/jobs/${row.transcription_job}`,{headers:{Authorization:`Bearer ${env.WHISPER_SERVICE_TOKEN}`},signal:AbortSignal.timeout(10000)});
    if(!result.ok)throw error(502,'Could not check transcription progress');
    const job=await result.json();
    // Results return to the owner; the UI saves them with its usual revision check.
    return json(res,200,{status:job.status,text:job.status==='complete'?String(job.text||'').slice(0,300000):undefined,segments:job.status==='complete'?job.segments:undefined,error:job.status==='failed'?'Transcription failed. Check the companion logs and retry there.':undefined});
   }
   if(req.method==='DELETE'&&!action){
    if(row.transcription_job){
     if(!env.WHISPER_SERVICE_URL||!env.WHISPER_SERVICE_TOKEN)throw error(503,'Reconnect the companion service to remove this transcription job.');
     const job=await exchange(`${env.WHISPER_SERVICE_URL.replace(/\/$/,'')}/jobs/${row.transcription_job}`,{method:'DELETE',headers:{Authorization:`Bearer ${env.WHISPER_SERVICE_TOKEN}`},signal:AbortSignal.timeout(15000)});
     if(job.status!==404&&!job.ok)throw error(job.status===409?409:503,'Finish transcription or reconnect the companion before deleting this talk.');
    }
    if(row.audio_path)await store('storage/v1/object/'+bucket,{method:'DELETE',body:{prefixes:[row.audio_path]}});
    await store(`rest/v1/tb_recordings?${selector}`,{method:'DELETE'});return json(res,200,{ok:true});
   }
   throw error(405,'Method not allowed');
  }catch(err){return json(res,err.status||503,{error:err.status?err.message:'The library service is temporarily unavailable. Your local copy is kept.'});}
 };
}
