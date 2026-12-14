import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
const html = readFileSync("dist/index.html", "utf8");
const files = [
  "/",
  "/logo.svg",
  "/bay.svg",
  "/mobile.svg",
  "/manifest.webmanifest",
  ...Array.from(html.matchAll(/(?:src|href)="(\/assets\/.*?)"/g), (m) => m[1]),
];
const version = createHash("sha256");
for (const file of files)
  version.update(
    readFileSync(file === "/" ? "dist/index.html" : "dist" + file),
  );
writeFileSync(
  "dist/sw.js",
  `const cacheName='rasel-${version.digest("hex").slice(0, 16)}'
const assets=${JSON.stringify(files)}
self.addEventListener('install',event=>event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(assets)).then(()=>self.skipWaiting())))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const name of await caches.keys())if(name.startsWith('rasel-')&&name!==cacheName)await caches.delete(name)
 await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
 const u=new URL(event.request.url)
 if(event.request.method==='GET'&&u.origin===location.origin&&assets.includes(u.pathname))
 event.respondWith(caches.open(cacheName).then(async c=>(await c.match(u.pathname))||fetch(event.request)))
})`,
);
