// Service Worker: App-Dateien offline verfügbar machen. API-Anfragen (fremde Server) werden nie angefasst.
const CACHE = 'ki-studio-v9';
const ASSETS = ['./', './index.html', './lib/katalog.js', ...['uebersetzen', 'notizen', 'wissen', 'vorlagen', 'statistik', 'bibliothek'].map(n => `./lib/bereiche/${n}.js`), './manifest.webmanifest', './icon-192.png', './icon-512.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(caches.match(req).then(cached => {
    const net = fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => cached || caches.match('./index.html'));
    return cached || net;
  }));
});
