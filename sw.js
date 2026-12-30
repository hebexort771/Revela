// La app vive ahora en app/. Este archivo solo retira la versión anterior, que estaba en la raíz.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.delete('revela-1').then(() => self.registration.unregister())));
