// Guarda la web en el móvil para que funcione sin cobertura.
// Si cambias algún archivo, sube el número de versión.
const CACHE = 'amigo-invisible-v1';
const FILES = ['./', 'index.html', 'styles.css', 'app.js', 'data.js',
  'fonts/anton.woff2', 'fonts/inter-400.woff2', 'fonts/inter-600.woff2', 'fonts/inter-700.woff2'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// Primero intenta internet (por si hay cambios); si no hay, tira de lo guardado.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request).then(r => {
      const copy = r.clone();
      caches.open(CACHE).then(c => c.put(e.request, copy));
      return r;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('index.html')))
  );
});
