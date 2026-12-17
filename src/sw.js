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

// Lettertypen van Google Fonts. Zelfde adres als in index.html.
const FONTS = 'https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,600..700&family=JetBrains+Mono:wght@400..600&family=Plus+Jakarta+Sans:wght@400..700&display=swap';
const FONT_CACHE = 'spaans-fonts';
registerRoute(
  ({ url }) => ['https://fonts.googleapis.com', 'https://fonts.gstatic.com'].includes(url.origin),
  new CacheFirst({ cacheName: FONT_CACHE, plugins: [new CacheableResponsePlugin({ statuses: [200] }), new ExpirationPlugin({ maxEntries: 30 })] }),
);

/** Haalt de letters meteen op, zodat ze er ook na één bezoek offline zijn. Alleen de Latijnse tekenset is nodig. */
async function saveFonts() {
  const cache = await caches.open(FONT_CACHE);
  let css = await cache.match(FONTS);
  if (!css) {
    css = await fetch(FONTS);
    if (!css.ok) return;
    await cache.put(FONTS, css.clone());
  }
  const blocks = (await css.text()).split('/*').filter((b) => b.trim().startsWith('latin */'));
  const urls = [...new Set(blocks.flatMap((b) => [...b.matchAll(/url\((https:[^)]+)\)/g)].map((m) => m[1])))];
  await Promise.all(urls.map(async (url) => { if (!(await cache.match(url))) await cache.add(url); }));
}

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
  if (e.data?.type === 'REPAIR') e.waitUntil(Promise.allSettled([repair(), saveFonts()]));
});
