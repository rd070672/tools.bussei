// Save only a tool the reader explicitly chooses, and its local static assets.
const cacheName='bussei-saved-tools-v1'
const isTool=p=>/^\/(?:en\/)?tools\/[\w-]+\/?$/.test(p)
const isAsset=p=>/^\/(?:en\/)?(?:assets|images|tools)\/[\w./-]+\.(js|css|wasm|json|svg|png|woff2?|webp|jpg|html)$/.test(p)||p==='/en/english.js'
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()))
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()))
self.addEventListener('message',e=>{
 const data=e.data
 if(!e.ports.length||!isTool(data?.path)||!Array.isArray(data.files))return
 e.waitUntil((async()=>{
  try{
   const cache=await caches.open(cacheName)
   const files=[data.path,...data.files.filter(f=>typeof f==='string'&&!f.includes('..')&&isAsset(f))]
   await cache.addAll([...new Set(files)])
   e.ports[0].postMessage(true)
  }catch{e.ports[0].postMessage(false)}
 })())
})
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url)
 if(e.request.mode==='navigate'&&u.origin===location.origin&&['/','/en/','/tools/','/en/tools/'].includes(u.pathname)){
  e.respondWith(fetch(e.request).catch(async()=>{
   const pages=(await (await caches.open(cacheName)).keys()).map(r=>new URL(r.url).pathname).filter(isTool)
   const lang=u.pathname.startsWith('/en/')?'en':'ja'
   const title=lang==='en'?'Saved calculators':'保存した計算ツール'
   const links=pages.map(path=>'<li><a href="'+path+'">'+path.split('/').filter(Boolean).at(-1)+'</a></li>').join('')
   return new Response('<!DOCTYPE html><html lang="'+lang+'"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Bussei Tools</title><main style="font:18px/2 system-ui;margin:7vw"><h1>Bussei Tools</h1><h2>'+title+'</h2><ul>'+links+'</ul></main></html>',{headers:{'Content-Type':'text/html;charset=utf-8'}})
  }))
  return
 }
 if(e.request.method!=='GET'||u.origin!==location.origin||(!isTool(u.pathname)&&!isAsset(u.pathname)))return
 e.respondWith(fetch(e.request).catch(async()=>await (await caches.open(cacheName)).match(u.pathname)||Response.error()))
})
