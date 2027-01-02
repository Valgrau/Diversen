'use strict';
// Eerst het net, zodat nieuwe versies meteen doorkomen. Zonder verbinding de laatst bewaarde kopie.
const NAAM='neerslag-ipad-9';
const BESTANDEN=['./','index.html','app.js','extra.js','verband.js','vertraging.js','vertraging-data.js','prijzen.js','historiek.js','grondwater.js','grondwater.json','grondwater-binderveld.json','manifest.webmanifest','icoon-180.png'];
self.addEventListener('install',(e)=>{e.waitUntil(caches.open(NAAM).then((c)=>c.addAll(BESTANDEN)));self.skipWaiting()});
self.addEventListener('activate',(e)=>{e.waitUntil(caches.keys().then((k)=>Promise.all(k.filter((n)=>n.startsWith('neerslag-ipad-')&&n!==NAAM).map((n)=>caches.delete(n)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',(e)=>{
  if(e.request.method!=='GET'||!e.request.url.startsWith(self.registration.scope))return;
  e.respondWith(fetch(e.request).then((r)=>{
    if(r.ok){const k=r.clone();e.waitUntil(caches.open(NAAM).then((c)=>c.put(e.request,k)))}
    return r;
  }).catch(async()=>(await caches.match(e.request,{ignoreSearch:true}))||Response.error()));
});
