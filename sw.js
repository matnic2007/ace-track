// Ace Track service worker: caches the app so it runs with no network at all.
// Network first, cache as fallback: in airplane mode the network fails instantly
// and the cached copy is used; if the iPad is ever online, it refreshes the cache.
const CACHE = 'acetrack-v18';
const ASSETS = [
  './', './index.html', './app.css', './app.js', './manifest.webmanifest',
  './icons/icon-120.png', './icons/icon-152.png', './icons/icon-167.png', './icons/icon-180.png',
  './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png',
  './practice/', './practice/index.html', './practice/manifest.webmanifest',
  './icons/practice-120.png', './icons/practice-152.png', './icons/practice-167.png', './icons/practice-180.png',
  './icons/practice-192.png', './icons/practice-512.png',
];
// Always ask the server, never the browser's short-term file cache, so an update never mixes old and new files.
const fresh = url => new Request(url, { cache: 'no-cache' });
const saveAll = () => caches.open(CACHE).then(c => c.addAll(ASSETS.map(fresh)));

self.addEventListener('install', e => {
  e.waitUntil(saveAll().then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// The page asks for this if it finds anything missing from the offline copy.
self.addEventListener('message', e => {
  if (e.data !== 'prepare') return;
  e.waitUntil(saveAll().then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request.url, { cache: 'no-cache' })  // by URL: a page-load request can't be copied with new options
      .then(res => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true })
        .then(hit => hit || caches.match('./index.html')))
  );
});
