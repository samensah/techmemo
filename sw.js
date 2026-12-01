const SHELL='techbible-shell-v1';
const FILES=['/workspace.html','/assets/studio.css','/assets/app.js','/assets/core.mjs','/assets/device.mjs','/assets/scripture.mjs','/assets/capture.mjs','/assets/icon.svg','/assets/icon-180.png','/assets/icon-192.png','/assets/icon-512.png','/manifest.webmanifest','/assets/bible/catalog.json','/assets/bible/BSB-books.json','/assets/bible/BSB-JHN-1.json'];
self.addEventListener('install',event=>event.waitUntil(caches.open(SHELL).then(cache=>cache.addAll(FILES))));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('techbible-shell-')&&k!==SHELL).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{const url=new URL(event.request.url);if(event.request.method!=='GET'||url.origin!==location.origin||url.pathname.startsWith('/api/'))return;
 if(event.request.mode==='navigate'){event.respondWith(fetch(event.request).catch(()=>caches.match('/workspace.html')));return;}
 if(FILES.includes(url.pathname))event.respondWith(caches.open(SHELL).then(async cache=>{const saved=await cache.match(event.request);const live=fetch(event.request).then(response=>{if(response.ok)cache.put(event.request,response.clone());return response;});if(saved){event.waitUntil(live.catch(()=>{}));return saved;}return live;}));
});
