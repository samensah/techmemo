// Coalesce typing bursts without cloning/writing the whole talk per keystroke.
export function createDraftSaver(persist,{delay=350,maxWait=2000,now=Date.now,setTimer=setTimeout,clearTimer=clearTimeout}={}){
 const pending=new Map();
 const cancel=id=>{const entry=pending.get(id);if(entry){clearTimer(entry.timer);pending.delete(id);}};
 const flush=async id=>{const entries=id===undefined?[...pending.entries()]:pending.has(id)?[[id,pending.get(id)]]:[];const writes=[];for(const [key,entry] of entries){cancel(key);writes.push(persist(entry.talk));}await Promise.all(writes);};
 return {schedule(talk){const started=pending.get(talk.id)?.started??now();cancel(talk.id);const wait=Math.max(0,Math.min(delay,maxWait-(now()-started)));const entry={talk,started,timer:setTimer(()=>{void flush(talk.id);},wait)};pending.set(talk.id,entry);},cancel,flush,get size(){return pending.size}};
}
