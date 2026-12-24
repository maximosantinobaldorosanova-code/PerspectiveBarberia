/* Perspective barberia Service Worker
 * - Precache app shell
 * - Offline support after first load
 * - Network-first for navigations (HTML)
 * - Cache-first for same-origin static assets (hashed by Vite)
 * - Runtime cache for Google Fonts
 * Bump CACHE_VERSION when releasing changes.
 */
const CACHE_VERSION = 'perspective-barberia-v16-2026-12-24';
const STATIC_CACHE = `static-${CACHE_VERSION}`;
const RUNTIME_CACHE = `runtime-${CACHE_VERSION}`;

const APP_SHELL = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/favicon.ico',
  '/icons/favicon.png',
  '/icons/favicon-32.png',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/icons/apple-touch-icon.png',
  '/images/logo-perspective.jpg',
  '/images/excel.png',
];

async function precacheAppShell(cache) {
  // Cache core shell
  await Promise.all(
    APP_SHELL.map(async (url) => {
      try {
        const req = new Request(url, { cache: 'reload' });
        const res = await fetch(req);
        if (res && res.ok) {
          await cache.put(url, res);
        }
      } catch (err) {
        console.warn('[SW] No se pudo precachear:', url, err);
      }
    })
  );

  // Discover and cache hashed assets referenced by index.html
  try {
    const indexRes = await cache.match('/index.html');
    const html = indexRes ? await indexRes.clone().text() : '';
    const assetUrls = new Set();
    const regex = /(?:src|href)=["']([^"']+)["']/g;
    let m;
    while ((m = regex.exec(html)) !== null) {
      const raw = m[1];
      if (!raw) continue;
      if (raw.startsWith('https://fonts.googleapis.com')) continue; // handled at runtime
      if (raw.startsWith('https://') || raw.startsWith('http://') || raw.startsWith('//')) continue;
      if (raw.startsWith('/')) assetUrls.add(raw);
    }
    await Promise.all(
      [...assetUrls].map(async (url) => {
        if (url === '/' || url === '/index.html') return;
        try {
          const req = new Request(url, { cache: 'reload' });
          const res = await fetch(req);
          if (res && res.ok) {
            await cache.put(url, res);
          }
        } catch (err) {
          console.warn('[SW] No se pudo precachear asset:', url, err);
        }
      })
    );
  } catch (err) {
    console.warn('[SW] No se pudieron detectar assets del index:', err);
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(STATIC_CACHE);
      await precacheAppShell(cache);
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key !== STATIC_CACHE && key !== RUNTIME_CACHE)
          .map((key) => caches.delete(key))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

function isNavigationRequest(request) {
  return (
    request.mode === 'navigate' ||
    (request.method === 'GET' && request.headers.get('accept')?.includes('text/html'))
  );
}

function isCacheableAsset(url) {
  // Vite hashed assets: /assets/*.js|css|svg|png|woff2 etc
  if (url.pathname.startsWith('/assets/')) return true;
  if (url.pathname.startsWith('/icons/')) return true;
  if (url.pathname === '/manifest.webmanifest') return true;
  if (url.pathname === '/favicon.ico') return true;
  if (url.pathname === '/favicon.svg') return true;
  return false;
}

async function networkFirst(request) {
  const cache = await caches.open(STATIC_CACHE);
  try {
    const response = await fetch(request);
    if (response && response.ok) {
      cache.put(request, response.clone());
      // Also cache the root URL for offline start
      if (request.url.includes(self.location.origin)) {
        const url = new URL(request.url);
        if (url.pathname !== '/') {
          cache.put('/', response.clone()).catch(() => {});
        }
      }
    }
    return response;
  } catch (err) {
    // Try exact match, then fall back to index.html / root
    const cached = await cache.match(request, { ignoreSearch: true });
    if (cached) return cached;
    const fallback = await cache.match('/index.html') || await cache.match('/');
    if (fallback) return fallback;
    return new Response(
      '<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Perspective barberia</title><style>body{font-family:system-ui,sans-serif;padding:24px;max-width:640px;margin:40px auto;color:#f3efe6;background:#111111}h1{margin:0 0 8px}</style></head><body><h1>Perspective barberia</h1><p>No hay conexiÃ³n y la aplicaciÃ³n todavÃ­a no se cargÃ³ por completo. Conectate a internet y abrila una vez para habilitar el modo sin conexiÃ³n.</p></body></html>',
      { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
    );
  }
}

async function cacheFirst(request, cacheName = STATIC_CACHE) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;
  try {
    const response = await fetch(request);
    if (response && (response.ok || response.type === 'opaque')) {
      cache.put(request, response.clone());
    }
    return response;
  } catch (err) {
    return new Response('', { status: 504, statusText: 'Offline' });
  }
}

async function staleWhileRevalidate(request, cacheName = RUNTIME_CACHE) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  const fetchPromise = fetch(request)
    .then((response) => {
      if (response && (response.ok || response.type === 'opaque')) {
        cache.put(request, response.clone());
      }
      return response;
    })
    .catch(() => null);

  if (cached) return cached;
  const response = await fetchPromise;
  if (response) return response;
  return new Response('', { status: 504, statusText: 'Offline' });
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Navigations: network-first
  if (isNavigationRequest(request)) {
    event.respondWith(networkFirst(request));
    return;
  }

  // Same-origin static assets
  if (url.origin === self.location.origin) {
    if (isCacheableAsset(url)) {
      event.respondWith(cacheFirst(request, STATIC_CACHE));
      return;
    }
    // Other same-origin GETs (e.g. vite dev): try network, fallback cache
    event.respondWith(
      (async () => {
        try {
          const response = await fetch(request);
          if (response && response.ok) {
            const cache = await caches.open(RUNTIME_CACHE);
            cache.put(request, response.clone());
          }
          return response;
        } catch {
          const cache = await caches.open(RUNTIME_CACHE);
          const cached = await cache.match(request);
          return cached || new Response('', { status: 504 });
        }
      })()
    );
    return;
  }

  // Google Fonts (stylesheets + font files)
  if (
    url.origin === 'https://fonts.googleapis.com' ||
    url.origin === 'https://fonts.gstatic.com'
  ) {
    event.respondWith(staleWhileRevalidate(request, RUNTIME_CACHE));
    return;
  }

  // Everything else: network only (don't interfere)
});






