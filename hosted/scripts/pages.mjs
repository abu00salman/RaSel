import { readFileSync, writeFileSync, rmSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
const root = "pages-dist/",
  base = "/RaSel/";
const manifest = JSON.parse(readFileSync(root + "manifest.webmanifest"));
manifest.start_url = manifest.scope = base;
manifest.icons.forEach((i) => (i.src = base + i.src.slice(1)));
writeFileSync(root + "manifest.webmanifest", JSON.stringify(manifest));
for (const file of ["admin.html", "admin.js"])
  rmSync(root + file, { force: true });
writeFileSync(root + ".nojekyll", "");
const files = [
  "",
  "index.html",
  "logo.svg",
  "mobile.svg",
  "bay.svg",
  "manifest.webmanifest",
  ...manifest.icons.map((i) => i.src.slice(base.length)),
  "icons/180.png",
  ...readdirSync(root + "assets").map((x) => "assets/" + x),
];
const hash = createHash("sha256");
for (const path of files)
  hash.update(readFileSync(root + (path || "index.html")));
writeFileSync(
  root + "sw.js",
  `const cache='rasel-pages-${hash.digest("hex").slice(0, 14)}', files=${JSON.stringify(files.map((f) => base + f))}
self.addEventListener('install',e=>e.waitUntil(caches.open(cache).then(c=>c.addAll(files)).then(()=>self.skipWaiting())))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
for(const k of await caches.keys())if(k.startsWith('rasel-pages-')&&k!==cache)await caches.delete(k)
await clients.claim()
})()))
self.addEventListener('fetch',e=>{
const u=new URL(e.request.url)
if(e.request.method==='GET'&&u.origin===location.origin&&files.includes(u.pathname))
e.respondWith(caches.open(cache).then(async c=>(await c.match(u.pathname))||fetch(e.request)))
})`,
);
