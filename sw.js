// 電波がなくても前に開いた画面と予定を見られるようにする。いつもは新しいものを取りに行き、取れないときだけ控えを使う
const C="yoteicho-v1";
self.addEventListener("install",e=>self.skipWaiting());
self.addEventListener("activate",e=>e.waitUntil(self.clients.claim()));
self.addEventListener("fetch",e=>{
  const r=e.request; if(r.method!=="GET") return;
  const u=new URL(r.url); if(u.origin!==location.origin) return;
  e.respondWith(fetch(r).then(res=>{ if(res.ok){ const c=res.clone(); const k=u.origin+u.pathname; caches.open(C).then(x=>x.put(k,c)); } return res; })
    .catch(()=>caches.open(C).then(x=>x.match(u.origin+u.pathname)).then(m=>m||new Response("電波がつながっていません",{status:503,headers:{"Content-Type":"text/plain; charset=utf-8"}}))));
});
