const SHELL='techbible-shell-v11';
const FILES=['/workspace.html','/assets/studio.css','/assets/branding.css','/assets/app.js','/assets/draft-saver.mjs','/assets/device-lock.mjs','/assets/whisper-inference.mjs','/assets/transcription.mjs','/assets/whisper-worker.mjs','/assets/zip.mjs','/assets/core.mjs','/assets/device.mjs','/assets/scripture.mjs','/assets/capture.mjs','/assets/icon.svg','/assets/icon-180.png','/assets/icon-192.png','/assets/icon-512.png','/manifest.webmanifest','/assets/bible/catalog.json','/assets/bible/BSB-books.json','/assets/bible/BSB-JHN-1.json','/assets/bible/eng_kjv-books.json','/assets/bible/eng_kjv-JHN-1.json'];
self.addEventListener('install',event=>event.waitUntil(caches.open(SHELL).then(cache=>cache.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('techbible-shell-')&&k!==SHELL).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{const url=new URL(event.request.url);if(event.request.method!=='GET'||url.origin!==location.origin||url.pathname.startsWith('/api/'))return;
 if(event.request.mode==='navigate'){event.respondWith(fetch(event.request).catch(()=>caches.match('/workspace.html')));return;}
 // Prefer one current module graph. Serving stale worker/helper modules alongside
 // fresh app code can silently produce incompatible transcription responses.
 if(FILES.includes(url.pathname)||url.pathname.startsWith('/assets/whisper/'))event.respondWith(caches.open(SHELL).then(async cache=>{
  try{const response=await fetch(event.request);if(response.ok)await cache.put(event.request,response.clone());return response;}
  catch(error){const saved=await cache.match(event.request);if(saved)return saved;throw error;}
 }));
});
