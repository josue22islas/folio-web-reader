'use strict';
const VERSION='20261223-notebooks-v37b',PREFIX='folio-shell-',SHELL=PREFIX+VERSION,LIBS='folio-libs-v1';
const scope=new URL('./',self.location.href),url=p=>new URL(p,scope).href;
const ASSETS=['index.html','notebook.js?v=20261223-notebooks-v37b','category-icons.js?v=20261217-category-icons-v35','privacidad.html','adaptive-pdf.js?v=20261218-adaptive-height-v36','paper-physics.wasm?v=20261210-rust-v27','paper-rust.js?v=20261210-rust-v27','drive-library.js?v=20261223-notebooks-v37b','paper-webgl.js?v=20261210-rust-v27','library-store.js?v=20261223-notebooks-v37b','app.js?v=20261223-notebooks-v37b','style.css?v=20261223-notebooks-v37b','pwa.js?v=20261209-library-local-v18','manifest.webmanifest?v=14','apple-touch-icon.png?v=13','apple-touch-icon.png','icons/folio.svg','icons/folio-192.svg','icons/folio-512.svg'].map(url);
const LIBRARY=['https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/pdf.min.mjs','https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/pdf.worker.min.mjs','https://cdn.jsdelivr.net/npm/mammoth@1.10.0/mammoth.browser.min.js','https://cdn.jsdelivr.net/npm/dompurify@3.3.0/dist/purify.min.js'];
self.addEventListener('install',e=>e.waitUntil(caches.open(SHELL).then(c=>c.addAll(ASSETS.map(u=>new Request(u,{cache:'reload'}))))));
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const key of await caches.keys())if(key.startsWith(PREFIX)&&key!==SHELL)await caches.delete(key);await self.clients.claim()})()));
async function library(req){const c=await caches.open(LIBS);const hit=await c.match(req);if(hit)return hit;const res=await fetch(req);if(res.ok&&res.type!=='opaque')try{await c.put(req,res.clone())}catch{}return res}
self.addEventListener('message',e=>{
 if(e.data?.type==='SKIP_WAITING')self.skipWaiting();
 if(e.data?.type==='PREPARE_OFFLINE')e.waitUntil((async()=>{const result=await Promise.allSettled(LIBRARY.map(async u=>{const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);try{const res=await library(new Request(u,{mode:'cors',credentials:'omit',signal:controller.signal}));if(!res.ok)throw Error('download');return u}finally{clearTimeout(timer)}}));e.ports[0]?.postMessage({ok:result.every(x=>x.status==='fulfilled'),count:result.filter(x=>x.status==='fulfilled').length})})());
});
self.addEventListener('fetch',e=>{const req=e.request;if(req.method!=='GET')return;if(LIBRARY.includes(req.url)){e.respondWith(library(req));return}const u=new URL(req.url);if(u.origin!==scope.origin||!u.pathname.startsWith(scope.pathname))return;
 if(req.mode==='navigate'){e.respondWith((async()=>{try{const res=await fetch(req);if(res.ok)return res}catch{}return await (await caches.open(SHELL)).match(url('index.html'))||Response.error()})());return}
 if(u.pathname===new URL('paper-physics.wasm',scope).pathname){e.respondWith((async()=>{const c=await caches.open(SHELL),hit=await c.match(req);if(hit)return hit;const res=await fetch(req);if(res.ok)await c.put(req,res.clone());return res})());return}
 if(ASSETS.includes(req.url))e.respondWith((async()=>await (await caches.open(SHELL)).match(req)||fetch(req))());
});
