// The game, identity and authority always use the network. Only the outage
// page and its public icon are stored in Cache Storage, never a user's HTML.
const version='__ABYSS_SHELL_VERSION__';
const prefix='abyss-offline-';
const current=prefix+version;
const icon='/icons/abyss-192.png';
const fallback='/abyss-offline';
const offline=()=>new Response(`<!doctype html><html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#050b17"><title>Offline · SheeTy Abyss</title>
<style>
body{margin:0;display:grid;place-items:center;min-height:100vh;min-height:100dvh;background:radial-gradient(ellipse at 20% 18%,#12325a,transparent 65%),#050b17;color:#ecf7ff;font:17px/1.55 system-ui}
main{padding:28px;max-width:25em}img{border-radius:18px}small{display:block;color:#82e9ff;letter-spacing:.17em;font-weight:700;margin-top:18px}
h1{font-size:clamp(27px,7vw,40px);letter-spacing:-.04em;margin:4px 0}p{color:#b9cbe1}
a{display:inline-block;padding:13px 28px;background:#84f3fc;color:#07172d;border-radius:10px;text-decoration:none;font-weight:750}
</style></head><body><main><img src="${icon}" width="72" height="72" alt="">
<small>SHEETY ABYSS</small><h1>Connection lost</h1>
<p>Reconnect to launch a flight or check your cargo. Online play and rewards require a connection.</p>
<a href="/">Try again</a></main></body></html>`,{headers:{
 'Content-Type':'text/html; charset=utf-8',
 'Content-Security-Policy':"default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'"
}});
self.addEventListener('install',event=>event.waitUntil((async()=>{
 if(version==='disabled')return self.skipWaiting();
 const image=await fetch(icon,{credentials:'omit',redirect:'error',cache:'no-store'});
 if(!image.ok||image.headers.get('Content-Type')!=='image/png')throw Error('Icon unavailable');
 const cache=await caches.open(current);
 await cache.put(icon,image);
 await cache.put(fallback,offline());
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 const keys=await caches.keys();
 await Promise.all(keys.filter(k=>k.startsWith(prefix)&&k!==current).map(k=>caches.delete(k)));
 if(version==='disabled'){await self.registration.unregister();return;}
 await self.clients.claim();
})()));
self.addEventListener('message',event=>{
 if(event.data==='update-from-hangar')event.waitUntil(self.skipWaiting());
});
self.addEventListener('fetch',event=>{
 const req=event.request;
 if(version==='disabled'||req.method!=='GET')return;
 const url=new URL(req.url);
 if(url.origin!==self.location.origin||url.search)return;
 if(req.mode==='navigate'&&(url.pathname==='/'||url.pathname==='/SheeTyGame.html')){
  event.respondWith(fetch(req).catch(async()=>await caches.match(fallback,{cacheName:current})||offline()));
 }else if(req.destination==='image'&&url.pathname===icon){
  event.respondWith(caches.match(icon,{cacheName:current}).then(hit=>hit||fetch(req)));
 }
});
