const CACHE="kev-fusion-v27", IMG_CACHE="kev-fusion-img-v27", SDK_CACHE="kev-fusion-sdk-v27";
const CORE=["./","./index.html","./manifest.json","./styles.css","./data.js","./enrich.js","./maintenance.js","./app.js","./repair.js","./security.js","./perf.js","./firebase-config.js","./icon-192.png","./icon-512.png"];
self.addEventListener("install",e=>{self.skipWaiting();e.waitUntil(caches.open(CACHE).then(c=>Promise.all(CORE.map(u=>c.add(u).catch(()=>{})))));});
self.addEventListener("activate",e=>{
  e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE&&k!==IMG_CACHE&&k!==SDK_CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
function put(n,r,q){if(!r||(r.status!==200&&r.type!=="opaque"))return;caches.open(n).then(c=>c.put(q,r.clone())).catch(()=>{});}
function to(p,ms){return Promise.race([p,new Promise((_,j)=>setTimeout(()=>j(new Error("t")),ms))]);}
self.addEventListener("fetch",e=>{
  if(e.request.method!=="GET")return;
  const u=new URL(e.request.url),h=u.hostname;
  if(h.includes("firebasedatabase")||h.includes("firebaseio")||h.includes("googleapis.com/")){e.respondWith(fetch(e.request));return;}
  if(e.request.mode==="navigate"){
    e.respondWith(to(fetch(e.request).then(r=>{put(CACHE,r,e.request);return r;}),2500)
      .catch(()=>caches.match(e.request).then(c=>c||caches.match("./index.html")).then(c=>{if(c)fetch(e.request).then(r=>put(CACHE,r,e.request)).catch(()=>{});return c||Response.error();})));
    return;
  }
  if(h==="www.gstatic.com"||h==="fonts.gstatic.com"){e.respondWith(caches.match(e.request).then(c=>{if(c){fetch(e.request).then(r=>put(SDK_CACHE,r,e.request)).catch(()=>{});return c;}return fetch(e.request).then(r=>{put(SDK_CACHE,r,e.request);return r;});}));return;}
  if(h.includes("unsplash")||h.includes("images.")){e.respondWith(caches.match(e.request).then(c=>c||fetch(e.request).then(r=>{put(IMG_CACHE,r,e.request);return r;})));return;}
  if(u.origin===self.location.origin){e.respondWith(caches.match(e.request).then(c=>{const f=fetch(e.request).then(r=>{put(CACHE,r,e.request);return r;}).catch(()=>c);return c||f;}));return;}
  e.respondWith(fetch(e.request).catch(()=>caches.match(e.request)));
});
self.addEventListener("message",e=>{
  if(e.data==="SKIP_WAITING")self.skipWaiting();
  if(e.data==="PURGE_ALL"){caches.keys().then(ks=>Promise.all(ks.map(k=>caches.delete(k))));}
});
