// Pages: newest from the network, saved copy when offline. Hashed files and models: saved copy first.
const V = 'yijian-__BUILD__', BIG = 'yijian-big-__BIG__';
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(['./', './manifest.webmanifest', './icon.svg'/*__PAGES__*/])).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('yijian-') && n !== V && n !== BIG && !/models|shots/.test(n)).map(n => caches.delete(n)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (e.request.mode === 'navigate') { e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(V).then(k => k.put('./', c)); } return r; }).catch(() => caches.match('./'))); return; }
  const big = /\/(models|ort|mediapipe|body|person|fonts|demo)\//.test(u.pathname);
  e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(r => { if (r.ok && r.status === 200) { const c = r.clone(); caches.open(big ? BIG : V).then(k => k.put(e.request, c)).catch(() => {}); } return r; })));
});
