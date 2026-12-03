// Offline cache. Bump VERSION on every release so phones pick up the new files.
const VERSION = 'v5';
const CACHE = `poster-video-${VERSION}`;
const SHELL = [
  '/', '/index.html', '/manifest.webmanifest', '/sample.png',
  '/src/style.css', '/src/app.js', '/src/state.js', '/src/segment.js', '/src/render.js', '/src/export.js',
  '/src/effects/easing.js', '/src/effects/animations.js', '/src/effects/backgrounds.js',
  '/vendor/mp4-muxer.js', '/vendor/gifenc.esm.js', '/icons/icon-192.png', '/icons/icon-512.png',
];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // own files: network first so updates show up, cache when offline
  if (url.origin === location.origin) {
    e.respondWith(fetch(req).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(req, copy)); return r; })
      .catch(() => caches.match(req).then(r => r || caches.match('/index.html'))));
    return;
  }
  // Google Fonts: cache first
  if (/fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
    e.respondWith(caches.match(req).then(r => r || fetch(req).then(res => { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); return res; })));
  }
});
