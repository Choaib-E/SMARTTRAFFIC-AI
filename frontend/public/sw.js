// SmartTraffic AI — Production Service Worker
const CACHE_NAME = 'smarttraffic-static-v2';
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/vite.svg'
];

const NO_CACHE_DOMAINS = [
  'openstreetmap.org',
  'openstreetmap.de',
  'project-osrm.org',
  'arcgisonline.com',
  'photon.komoot.io',
  'open-meteo.com',
  'tomtom.com',
  'cartocdn.com'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Ne jamais mettre en cache les endpoints live (/api/) ni les services externes temps réel
  if (url.pathname.startsWith('/api') || NO_CACHE_DOMAINS.some((d) => url.hostname.includes(d))) {
    return;
  }

  // Cache-first pour les assets statiques bundlés
  if (event.request.method === 'GET' && (url.pathname.startsWith('/assets/') || STATIC_ASSETS.includes(url.pathname))) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        return cached || fetch(event.request).then((response) => {
          if (response && response.status === 200) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          }
          return response;
        });
      })
    );
  }
});
