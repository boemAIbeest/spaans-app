/* Service worker: zorgt dat de app zonder internet opent. */
import { cacheNames, clientsClaim, setCacheNameDetails } from 'workbox-core';
import { cleanupOutdatedCaches, createHandlerBoundToURL, getCacheKeyForURL, matchPrecache, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { CacheFirst } from 'workbox-strategies';
import { CacheableResponsePlugin } from 'workbox-cacheable-response';
import { ExpirationPlugin } from 'workbox-expiration';
import { RangeRequestsPlugin } from 'workbox-range-requests';

setCacheNameDetails({ prefix: 'spaans' });
clientsClaim(); // ook bij het allereerste bezoek wordt beluisterde audio al bewaard

// App en lesmateriaal: meteen compleet op het toestel.
const files = self.__WB_MANIFEST;
precacheAndRoute(files, { ignoreURLParametersMatching: [/.*/] });
cleanupOutdatedCaches();
registerRoute(new NavigationRoute(createHandlerBoundToURL('index.html')));

// Opnames: bewaren zodra je ze hebt beluisterd. De app vraagt ze in één stuk op, zodat ze echt
// in de cache passen; RangeRequests knipt er een deel uit als een speler daar toch om vraagt.
registerRoute(
  ({ url, sameOrigin }) => sameOrigin && /\/audio\/.+\.(mp3|wav)$/i.test(url.pathname),
  new CacheFirst({
    cacheName: 'spaans-audio',
    plugins: [
      new CacheableResponsePlugin({ statuses: [200] }),
      new RangeRequestsPlugin(),
      new ExpirationPlugin({ maxEntries: 1000, purgeOnQuotaError: true }),
    ],
  }),
);

/**
 * Apps op hetzelfde github.io-adres delen hun cache, en een andere app kan die leegmaken.
 * De app vraagt daarom bij elke start of alles er nog is; wat ontbreekt wordt opnieuw opgehaald.
 */
async function repair() {
  const cache = await caches.open(cacheNames.precache);
  await Promise.all(files.map(async (entry) => {
    const url = typeof entry === 'string' ? entry : entry.url;
    if (await matchPrecache(url)) return;
    const res = await fetch(url, { cache: 'reload' });
    if (res.ok) await cache.put(getCacheKeyForURL(url), res);
  }));
}

self.addEventListener('message', (e) => {
  if (e.data?.type === 'SKIP_WAITING') self.skipWaiting();
  if (e.data?.type === 'REPAIR') e.waitUntil(repair().catch(() => {}));
});
