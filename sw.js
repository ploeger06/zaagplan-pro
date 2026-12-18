/* All application data stays in browser storage. Only the public app shell is cached. */
const VERSION = '2026-12-18-stock-apps5';
const BASE = new URL('./', self.registration.scope);
const PREFIX = 'zaagplan-pro:' + BASE.pathname + ':';
const CACHE = PREFIX + VERSION;
const assets = ['./', 'style.css', 'calc.js', 'geometry.js', 'pdf.js', 'export.js', 'app.js', 'pwa.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable.png', 'apple-touch-icon.png', 'favicon.png'];
const shell = new URL('./', BASE).href;
const urls = new Set(assets.map(path => new URL(path, BASE).href));

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    try {
      await Promise.all(assets.map(async path => {
        const url = new URL(path, BASE).href;
        const response = await fetch(url, {cache: 'reload', credentials: 'same-origin'});
        if (!response.ok || response.redirected) throw new Error('Bestand niet beschikbaar: ' + path);
        if (path === './' && !(await response.clone().text()).includes('name="application-name" content="Zaagplan Pro"')) throw new Error('Geen zaagcalculator ontvangen.');
        if (path !== './' && (response.headers.get('content-type') || '').includes('text/html')) throw new Error('Onjuist bestand: ' + path);
        await cache.put(url, response);
      }));
      await self.skipWaiting();
    } catch (error) {
      await caches.delete(CACHE);
      throw error;
    }
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== BASE.origin) return;
  if (request.mode === 'navigate' && (url.pathname === BASE.pathname || url.pathname === BASE.pathname + 'index.html')) {
    event.respondWith((async () => {
      // The precached shell and scripts are always from the same version.
      const cache = await caches.open(CACHE);
      return (await cache.match(shell)) || fetch(request);
    })());
  } else if (urls.has(url.href)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      return (await cache.match(url.href)) || fetch(request);
    })());
  }
});
