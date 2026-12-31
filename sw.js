// MIR 2028 · service worker: funciona sin conexión y se actualiza solo.
const VERSION = 'v1.10.1';
const CACHE = 'mir2028-' + VERSION;
const CORE = ['./', './index.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('mir2028-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // La página: primero la red (para recibir versiones nuevas) y, sin conexión, la copia guardada.
  if (req.mode === 'navigate') {
    // Solo se guarda (y se muestra) una respuesta correcta que sea de verdad la app; con un error del servidor se usa la copia.
    const home = new URL('./', self.location).pathname;
    if (url.origin !== self.location.origin || (url.pathname !== home && url.pathname !== home + 'index.html')) return;
    const copy = () => caches.match('./index.html').then(r => r || caches.match('./'));
    e.respondWith(fetch(req).then(async r => {
      const good = r.ok && (await r.clone().text()).includes("const VERSION='");
      if (!good) return (await copy()) || r;
      const c = r.clone(); e.waitUntil(caches.open(CACHE).then(k => k.put('./index.html', c)));
      return r;
    }).catch(() => copy()));
    return;
  }
  // Fuentes de Google y archivos propios: copia guardada primero, y se guardan al usarse.
  const own = url.origin === self.location.origin, fonts = /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (!own && !fonts) return;
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => {
    if (r && (r.ok || r.type === 'opaque')) { const c = r.clone(); caches.open(CACHE).then(k => k.put(req, c)); }
    return r;
  })));
});
