// Service Worker der DPL-Feldaufnahme: hält die App für den Start ohne Netz vor.
// App-Dateien: zuerst Netz (damit Updates ankommen), ohne Netz aus dem Speicher.
// Bibliotheken und Schriften: aus dem Speicher, sonst Netz.
// Kartenkacheln werden nicht gespeichert (nur online, provisorisch).
const VER = 'dpl-v1';
const APP = ['./', './index.html', './manifest.json', './icon.svg'];
const LIB = [
  'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css',
  'https://fonts.googleapis.com/css2?family=Geist:wght@400;500;700&display=swap'
];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(VER);
    await Promise.all([...APP, ...LIB].map(u => c.add(new Request(u, { cache: 'reload' })).catch(() => {})));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== VER) await caches.delete(k);
    await self.clients.claim();
  })());
});

const fromCacheFirst = async req => {
  const c = await caches.open(VER), hit = await c.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok || res.type === 'opaque') c.put(req, res.clone());
  return res;
};

const fromNetworkFirst = async req => {
  const c = await caches.open(VER);
  try {
    const res = await Promise.race([
      fetch(req),
      new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 4000))
    ]);
    if (res.ok) c.put(req, res.clone());
    return res;
  } catch (err) {
    return (await c.match(req, { ignoreSearch: true })) ||
           (req.mode === 'navigate' && await c.match('./index.html')) ||
           Response.error();
  }
};

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.origin === location.origin) { e.respondWith(fromNetworkFirst(req)); return; }
  if (u.hostname === 'cdnjs.cloudflare.com' || u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com') {
    e.respondWith(fromCacheFirst(req));
  }
});
