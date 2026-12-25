'use strict';
// Cache the application shell only. Pairing and records never enter CacheStorage.
const version='niuma-1.5.0-v1';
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
