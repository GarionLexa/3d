const CACHE_NAME = 'balovstvo-3d-v8';
const CORE_FILES = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './three.min.js',
  './GLTFLoader.js',
  './models_db.json',
  './local_models.json',
  './ambient_audio.js',
  './search_hub.js',
  './sketch_3d.js',
  './studio_upgrade.js',
  './meshy.css',
  './meshy_core.js',
  './meshy_pbr.js',
  './meshy_anim.js',
  './meshy_print.js',
  './meshy_export.js',
  './meshy_agent.js',
  './meshy_ai.js',
  './models/thumbs/cesium-man.jpg',
  './models/thumbs/chronograph-watch.jpg',
  './models/thumbs/fox.jpg',
  './models/thumbs/kamaz-k5-54901.jpg',
  './models/thumbs/lantern.jpg',
  './models/thumbs/milk-truck.jpg',
  './models/thumbs/sheen-chair.jpg',
  './models/thumbs/sunglasses.jpg',
  './models/thumbs/toy-car.jpg',
  './models/thumbs/vase-flowers.jpg',
  './models/thumbs/water-bottle.jpg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.allSettled(CORE_FILES.map((url) => cache.add(url)))
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  // Страницы: сначала сеть (свежая версия), при обрыве — копия из кэша.
  if (event.request.mode === 'navigate' || event.request.destination === 'document') {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          if (response && response.status === 200) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return response;
        })
        .catch(() => caches.match(event.request).then((hit) => hit || caches.match('./index.html')))
    );
    return;
  }

  // Скрипты, JSON и локальные .glb: cache-first + фоновое обновление.
  // Так модели из /models и сама студия работают офлайн и без VPN.
  event.respondWith(
    caches.match(event.request).then((cached) => {
      const network = fetch(event.request)
        .then((response) => {
          if (response && response.status === 200) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return response;
        })
        .catch(() => cached);
      if (cached) {
        event.waitUntil(network.catch(() => {}));
        return cached;
      }
      return network;
    })
  );
});
