// كاش خفيف: هيكل الموقع والصور فقط. الموديلات 3D من الشبكة دائمًا حتى لا تثقل الذاكرة.
const CACHE = 'youmna-shell-v5';
const SHELL = ['./', 'index.html', 'data.js', 'tour.js', 'furniture.js', 'manifest.webmanifest',
  'images/01-exterior-day.webp', 'images/03-dollhouse-cutaway.webp'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.pathname.includes('/models/')) return; // الموديلات: شبكة فقط
  e.respondWith(
    fetch(e.request).then(res => {
      const copy = res.clone();
      caches.open(CACHE).then(c => c.put(e.request, copy));
      return res;
    }).catch(() => caches.match(e.request))
  );
});
