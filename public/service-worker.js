const CACHE_NAME = 'natural-tuner-shell-v8';
const APP_ROOT = new URL('./', self.registration.scope);
const APP_DOCUMENTS = [
  APP_ROOT.href,
  new URL('raga-practice.html', APP_ROOT).href,
  new URL('bansax-lab.html', APP_ROOT).href,
  new URL('bansax-analysis.html', APP_ROOT).href,
  // Сторінка атласу входить у збірку релізу, тому мусить відкриватись і без мережі —
  // інакше обіцянка «працює офлайн» стосувалась би не всіх сторінок збірки.
  new URL('prototypes/atlas.html', APP_ROOT).href,
];

function isInsideAppScope(url) {
  return url.origin === self.location.origin && url.pathname.startsWith(APP_ROOT.pathname);
}

async function precacheAppShell() {
  const cache = await caches.open(CACHE_NAME);
  const essential = [
    new URL('manifest.webmanifest', APP_ROOT).href,
    new URL('icon.svg', APP_ROOT).href,
    new URL('icons/icon-192.png', APP_ROOT).href,
    new URL('icons/icon-512.png', APP_ROOT).href,
    new URL('worklets/pcm-capture-processor.js', APP_ROOT).href,
  ];

  for (const documentUrl of APP_DOCUMENTS) {
    const response = await fetch(documentUrl, { cache: 'reload' });
    if (!response.ok) {
      throw new Error(`Could not precache app document ${documentUrl}: HTTP ${response.status}`);
    }
    await cache.put(documentUrl, response.clone());
    const html = await response.text();
    const pageBase = new URL(documentUrl);
    const references = [...html.matchAll(/(?:src|href)=["']([^"']+)["']/gu)]
      .map((match) => new URL(match[1], pageBase).href);

    for (const href of new Set([...references, ...essential])) {
      const url = new URL(href);
      if (!isInsideAppScope(url)) continue;
      try {
        const asset = await fetch(url.href, { cache: 'reload' });
        if (asset.ok && asset.type !== 'opaque') await cache.put(url.href, asset.clone());
      } catch {
        // An optional asset must not prevent the shell from installing.
      }
    }
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(precacheAppShell().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith('natural-tuner-shell-') && key !== CACHE_NAME).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || !isInsideAppScope(url)) return;
  if (request.mode === 'navigate') {
    // Raga and Sa are URL parameters, while the cached document shell is shared.
    // Strip query/hash from the cache key so saved practice links reopen offline.
    const documentUrl = new URL(url.href);
    documentUrl.search = '';
    documentUrl.hash = '';
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const fresh = await fetch(request);
        if (fresh.ok) await cache.put(documentUrl.href, fresh.clone());
        return fresh;
      } catch {
        return (await cache.match(documentUrl.href)) || (await cache.match(APP_ROOT.href)) ||
          new Response('Natural Tuner недоступний офлайн: спочатку відкрий застосунок онлайн.', {
            status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          });
      }
    })());
    return;
  }
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);
    if (cached) return cached;
    try {
      const response = await fetch(request);
      if (response.ok && response.type === 'basic') await cache.put(request, response.clone());
      return response;
    } catch {
      return new Response('Ресурс відсутній у локальному кеші.', {
        status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      });
    }
  })());
});
