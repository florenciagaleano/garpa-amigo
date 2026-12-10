/* Garpa Amigo: service worker.
 * - Guarda la app en el celular para poder abrirla sin señal.
 * - Muestra los avisos (notificaciones push).
 * Los datos de los grupos NO se guardan acá: los guarda la app (localStorage).
 */
const VERSION = 'v1';
const STATIC = `estatico-${VERSION}`; // /_next/static: nunca cambian (tienen hash)
const PAGES = `paginas-${VERSION}`; // HTML y datos de navegación: red primero
const OFFLINE_URL = '/sin-conexion';
const PRECACHE = [OFFLINE_URL, '/grupos', '/icons/icon-192.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(PAGES).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key !== STATIC && key !== PAGES) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Supabase, PostHog, etc.: siempre directo a la red.
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname === '/sw.js') return;
  // Los links de invitación y de resumen no se guardan.
  if (/^\/(u|r)\//.test(url.pathname)) return;

  if (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/icons/') || url.pathname.startsWith('/brand/')) {
    event.respondWith(cacheFirst(req));
    return;
  }
  const isPage = req.mode === 'navigate';
  const isRsc = req.headers.get('RSC') === '1' || url.searchParams.has('_rsc');
  if (isPage || isRsc) event.respondWith(networkFirst(req, isPage));
});

async function cacheFirst(req) {
  const cache = await caches.open(STATIC);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone());
  return res;
}

async function networkFirst(req, isPage) {
  const cache = await caches.open(PAGES);
  try {
    const res = await fetch(req);
    if (res.ok && res.type === 'basic') cache.put(req, res.clone());
    return res;
  } catch {
    const hit = await cache.match(req);
    if (hit) return hit;
    if (isPage) return (await cache.match(OFFLINE_URL)) || Response.error();
    return Response.error();
  }
}

// ---------- Avisos ----------
self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: 'Garpa Amigo', body: event.data ? event.data.text() : '' };
  }
  event.waitUntil(self.registration.showNotification(data.title || 'Garpa Amigo', {
    body: data.body || '',
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    tag: data.tag, // avisos del mismo grupo se reemplazan en vez de amontonarse
    renotify: Boolean(data.tag),
    data: { url: data.url || '/grupos' },
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || '/grupos', self.location.origin);
  if (target.origin !== self.location.origin) return;
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) {
      if (new URL(w.url).origin === target.origin && 'focus' in w) {
        await w.focus();
        return w.navigate(target.href);
      }
    }
    return self.clients.openWindow(target.href);
  })());
});
