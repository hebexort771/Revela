// Permite usar Revela sin internet. No hay que cambiar nada aquí al publicar una versión nueva.
const CACHE = 'revela-app-1';
const ARCHIVOS = ['./', 'index.html', 'estilos.css', 'motor.js', 'presets.js', 'formatos.js', 'efectos.js', 'app.js', '../manifest.webmanifest', '../fuentes/archivo.woff2', '../iconos/icono-192.png', '../iconos/icono-512.png'];

self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(l => Promise.all(l.filter(k => k.startsWith('revela-app-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())
));
// Primero la red, para recibir las mejoras; si no hay conexión, la copia guardada
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => {
    if (r.ok) { const copia = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copia)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
