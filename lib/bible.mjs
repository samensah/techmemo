export const PUBLIC_BIBLE = 'https://bible.helloao.org/api';
export function biblePath(path) {
  if(typeof path!=='string'||!(/^(available_translations\.json|[A-Za-z0-9_-]+\/(books|complete)\.json|[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+\/[0-9]{1,3}\.json)$/.test(path)))return null;
  return path;
}
export function createBibleHandler({env=process.env,exchange=fetch}={}){
 return async(req,res)=>{
  if(req.method!=='GET'){res.statusCode=405;res.end();return;}
  const path=biblePath(req.query?.path);if(!path){res.statusCode=400;res.end('Invalid Bible path');return;}
  const base=(env.BIBLE_API_BASE_URL||PUBLIC_BIBLE).replace(/\/$/,'');
  try{
   const result=await exchange(`${base}/${path}`,{signal:AbortSignal.timeout(20000)});
   if(!result.ok){res.statusCode=result.status===404?404:502;res.end('Bible content unavailable');return;}
   const body=await result.text();if(Buffer.byteLength(body)>4*1024*1024){res.statusCode=413;res.end('Translation is too large for this proxy; use the mirror directly.');return;}
   JSON.parse(body);res.setHeader('Content-Type','application/json');res.setHeader('Cache-Control','public, s-maxage=86400, stale-while-revalidate=604800');res.setHeader('X-Bible-Source',env.BIBLE_API_BASE_URL?'mirror':'upstream');res.end(body);
  }catch{res.statusCode=502;res.end('Bible content unavailable. Try a downloaded translation offline.');}
 };
}
