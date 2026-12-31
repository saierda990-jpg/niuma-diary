'use strict';
// Cache the application shell only. Pairing and records never enter CacheStorage.
const appVersion='1.5.6',version='niuma-'+appVersion+'-v1';
self.addEventListener('message',event=>{
 if(event.data==='shell-version')event.source?.postMessage({type:'shell-version',version:appVersion});
});
const assets=['/','/app.webmanifest','/touch.png','/panel.css','/mobile.css','/panel.js','/mobile.js','/pasture.js','/ranch.js','/weather.js','/golf-course.png'];
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(version);
 await cache.addAll(assets);
 await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith('niuma-')&&key!==version)await caches.delete(key);
 await clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url);
 if(event.request.method!=='GET'||url.origin!==location.origin||!assets.includes(url.pathname))return;
 event.respondWith(caches.open(version).then(cache=>cache.match(url.pathname)).then(hit=>hit||fetch(event.request)));
});
