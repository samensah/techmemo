import * as device from './device.mjs';
import {chapterPaths} from './core.mjs';
const CACHE='techbible-scripture-v1';
export async function bibleJson(path,{signal}={}){
 const cache=await caches.open(CACHE),url=`/api/bible/${path}`;
 const saved=await cache.match(url);if(saved)return saved.json();
 const response=await fetch(url,{signal:signal||AbortSignal.timeout(20000)});if(!response.ok)throw new Error('This passage is not downloaded. Connect to the internet to read it.');
 const body=await response.clone().json();await cache.put(url,response);return body;
}
export async function downloadTranslation(translation,onProgress,signal){
 const books=await bibleJson(`${translation.id}/books.json`,{signal});
 const paths=chapterPaths(translation.id,books.books);let next=0,done=0;
 await device.put('downloads',{...translation,complete:false,downloaded:0,total:paths.length});
 await Promise.all(Array.from({length:4},async()=>{while(next<paths.length){if(signal.aborted)throw new DOMException('Download cancelled','AbortError');const path=paths[next++];await bibleJson(path,{signal});done++;onProgress(done,paths.length);}}));
 const result={...translation,complete:true,downloaded:done,total:paths.length,savedAt:new Date().toISOString()};await device.put('downloads',result);return result;
}
export async function deleteTranslation(id){const cache=await caches.open(CACHE);for(const request of await cache.keys())if(new URL(request.url).pathname.startsWith(`/api/bible/${id}/`))await cache.delete(request);await device.remove('downloads',id);}
