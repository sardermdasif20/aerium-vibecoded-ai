// Only the public shell is cached. Personal records and API responses always use the local service.
const VERSION='aerium-shell-v1.4.2';
const PUBLIC=['/','/index.html','/manifest.webmanifest','/registry.json','/core/ui.js','/core/extensions.js','/core/desktop.js?v=1.4.2','/core/themes.js?v=1.4.2','/core/desktop.css','/core/editions.css','/assets/space-grotesk.woff2','/assets/cormorant-garamond.woff2','/assets/fraunces.woff2','/assets/instrument-sans.woff2','/assets/theme-monochrome-lime.webp','/assets/theme-dark-fantasy.webp','/assets/theme-solar-dunes.webp','/assets/icons.svg','/assets/mark.svg','/assets/dm-sans.woff2','/assets/paradise.webp','/assets/intelligence.webp','/assets/developer.webp','/assets/electronics.webp','/assets/wonderland.webp'];
// Keep the chat's startup screen available even when the local backend stops.
PUBLIC.push('/modules/intelligence/index.js?v=1.4.2','/modules/intelligence/chat.js?v=1.4.2',
 '/modules/intelligence/chat.css?v=1.4.2','/modules/intelligence/studio.css',
 '/modules/intelligence/common.js','/modules/intelligence/labs.js','/modules/intelligence/research.js');
self.addEventListener('install',event=>event.waitUntil(caches.open(VERSION).then(cache=>cache.addAll(PUBLIC.map(path=>new Request(path,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(Promise.all([caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('aerium-shell-')&&k!==VERSION).map(k=>caches.delete(k)))),self.clients.claim()])));
self.addEventListener('fetch',event=>{const url=new URL(event.request.url);if(event.request.method!=='GET'||url.origin!==self.location.origin||!PUBLIC.includes(url.pathname+url.search))return;
 event.respondWith(fetch(event.request,{cache:'no-cache'}).then(resp=>{if(resp.ok){const copy=resp.clone();event.waitUntil(caches.open(VERSION).then(cache=>cache.put(event.request,copy)));}return resp;}).catch(()=>caches.match(event.request)));
});
