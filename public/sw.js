const CACHE_NAME = 'estante-virtual-v3';
const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/logo.png',
  '/icon-192.png',
  '/icon-512.png',
  '/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      await Promise.allSettled(PRECACHE_URLS.map((url) => cache.add(url)));

      // Lê os bundles versionados (/assets/*.js e /assets/*.css) direto do index.html
      // para que o app já funcione 100% offline mesmo após um único acesso.
      try {
        const response = await fetch('/index.html', { cache: 'no-store' });
        if (response.ok) {
          await cache.put('/index.html', response.clone());
          const html = await response.text();
          const matches = html.match(/(?:\.?\/)assets\/[^"'\s>]+/g) || [];
          const uniqueAssets = [
            ...new Set(matches.map((path) => path.replace(/^\.\/assets\//, '/assets/'))),
          ];
          await Promise.allSettled(uniqueAssets.map((url) => cache.add(url)));
        }
      } catch {
        // Ignora caso esteja em ambiente sem rede durante a instalação
      }
    })()
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  // Nunca intercepta requisições externas (Supabase, Google Fonts etc.)
  if (url.origin !== self.location.origin) return;

  // Ignora módulos internos do Vite em modo dev
  if (
    url.pathname.startsWith('/@') ||
    url.pathname.startsWith('/src/') ||
    url.pathname.startsWith('/node_modules/') ||
    url.search.includes('t=')
  ) {
    return;
  }

  // Navegação (HTML): rede primeiro e fallback para o index.html offline
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('/index.html', copy));
          }
          return response;
        })
        .catch(() => caches.match('/index.html').then((res) => res || caches.match('/')))
    );
    return;
  }

  // Bundles versionados do Vite (/assets/*): Cache-First para abertura offline imediata
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        });
      })
    );
    return;
  }

  // Demais arquivos estáticos: Stale-While-Revalidate
  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached);

      return cached || networkFetch;
    })
  );
});