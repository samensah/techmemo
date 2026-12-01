let connection;
export function database(){return connection ||= new Promise((resolve,reject)=>{const request=indexedDB.open('techbible-device',1);request.onupgradeneeded=()=>{const db=request.result;db.createObjectStore('talks',{keyPath:'id'});db.createObjectStore('kv');db.createObjectStore('chunks',{keyPath:'key'});db.createObjectStore('downloads',{keyPath:'id'});};request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(new Error('Device storage is unavailable. Check your browser storage settings.'));});}
async function operation(store,mode,fn){const db=await database();return new Promise((resolve,reject)=>{const tx=db.transaction(store,mode),request=fn(tx.objectStore(store));let value;request.onsuccess=()=>{value=request.result};tx.oncomplete=()=>resolve(value);tx.onerror=()=>reject(tx.error||new Error('Device storage failed.'));tx.onabort=()=>reject(tx.error||new Error('Device storage is full. Export your recordings.'));});}
export const get=(store,key)=>operation(store,'readonly',s=>s.get(key));
export const put=(store,value,key)=>operation(store,'readwrite',s=>key===undefined?s.put(value):s.put(value,key));
export const remove=(store,key)=>operation(store,'readwrite',s=>s.delete(key));
export const all=store=>operation(store,'readonly',s=>s.getAll());
export const library=async owner=>(await all('talks')).filter(t=>t.owner_id===owner).sort((a,b)=>b.recorded_at.localeCompare(a.recorded_at));
export async function chunks(id){return (await all('chunks')).filter(c=>c.talk===id).sort((a,b)=>a.order-b.order);}
export async function clearChunks(id){for(const c of await chunks(id))await remove('chunks',c.key);}
