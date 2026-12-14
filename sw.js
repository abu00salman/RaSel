const cache='rasel-pages-6cc40e27e58a7e', files=["/RaSel/","/RaSel/index.html","/RaSel/logo.svg","/RaSel/mobile.svg","/RaSel/bay.svg","/RaSel/manifest.webmanifest","/RaSel/icons/192.png","/RaSel/icons/512.png","/RaSel/icons/mask.png","/RaSel/icons/180.png","/RaSel/assets/index-C5VRiIGc.js","/RaSel/assets/index-DwSms4bu.css"]
self.addEventListener('install',e=>e.waitUntil(caches.open(cache).then(c=>c.addAll(files)).then(()=>self.skipWaiting())))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
for(const k of await caches.keys())if(k.startsWith('rasel-pages-')&&k!==cache)await caches.delete(k)
await clients.claim()
})()))
self.addEventListener('fetch',e=>{
const u=new URL(e.request.url)
if(e.request.method==='GET'&&u.origin===location.origin&&files.includes(u.pathname))
e.respondWith(caches.open(cache).then(async c=>(await c.match(u.pathname))||fetch(e.request)))
})