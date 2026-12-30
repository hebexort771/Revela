// Permite usar Revela sin internet. No hay que cambiar nada aquí al publicar una versión nueva.
const CACHE = 'revela-app-2';
const VENDOR = 'revela-app-vendor-1'; // sube el número solo si cambia algo dentro de vendor/
const ARCHIVOS = ['./', 'index.html', 'estilos.css', 'motor.js', 'presets.js', 'formatos.js', 'efectos.js', 'novedades.js', 'video.js', 'editor.js', 'app.js', '../manifest.webmanifest', '../fuentes/archivo.woff2', '../iconos/icono-192.png', '../iconos/icono-512.png'];

self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(l => Promise.all(l.filter(k => k.startsWith('revela-app-') && k !== CACHE && k !== VENDOR).map(k => caches.delete(k)))).then(() => self.clients.claim())
));
// Primero la red, para recibir las mejoras; si no hay conexión, la copia guardada
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  if (e.request.url.includes('/_recibido/')) return; // archivos que entrega la app de Android
  // Los decodificadores pesan y no cambian: se usa la copia guardada si ya está
  if (e.request.url.includes('/vendor/')) {
    e.respondWith(caches.match(e.request).then(c => c || fetch(e.request).then(r => { if (r.ok) { const copia = r.clone(); caches.open(VENDOR).then(k => k.put(e.request, copia)); } return r; })));
    return;
  }
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => {
    if (r.ok) { const copia = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copia)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
