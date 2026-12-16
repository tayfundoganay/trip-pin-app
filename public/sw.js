// Trip Pin service worker: uygulamayı ana ekrana eklenebilir yapar ve internet yokken
// son açılan sayfayı, harita parçalarını ve (uygulamanın kendi önbelleğindeki) pinleri gösterir.
// __BUILD__ derleme sırasında scripts/stamp-sw.mjs ile değiştirilir; her yayında eski önbellek silinir.
const VERSION = "__BUILD__";
const APP_CACHE = `trippin-app-${VERSION}`;
const TILE_CACHE = "trippin-tiles-v1";
const TILE_LIMIT = 2500;
const SCOPE = new URL(self.registration.scope);
const INDEX = SCOPE.pathname; // ör. /trip-pin-app/

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(APP_CACHE)
      .then((c) => c.addAll([INDEX, `${INDEX}manifest.webmanifest`, `${INDEX}icons/icon-192.png`, `${INDEX}maplibre-gl-worker.mjs`]))
      .catch(() => {})
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("trippin-app-") && k !== APP_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Sayfa, service worker devreye girmeden önce yüklediği dosyaları bildirir; onları da önbelleğe al.
self.addEventListener("message", (event) => {
  const data = event.data;
  if (!data || data.type !== "cache-urls" || !Array.isArray(data.urls)) return;
  event.waitUntil(
    (async () => {
      const app = await caches.open(APP_CACHE);
      const tiles = await caches.open(TILE_CACHE);
      for (const u of data.urls.slice(0, 400)) {
        try {
          const url = new URL(u);
          const cache = url.origin === SCOPE.origin ? app : isMapAsset(url) ? tiles : null;
          if (!cache || (await cache.match(u))) continue;
          const res = await fetch(u);
          if (res.ok) await cache.put(u, res);
        } catch {
          /* yoksay */
        }
      }
    })(),
  );
});

function isMapAsset(url) {
  return url.hostname === "tiles.openfreemap.org";
}

async function trimTiles() {
  const cache = await caches.open(TILE_CACHE);
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - TILE_LIMIT; i++) await cache.delete(keys[i]);
}

let putsSinceTrim = 0;

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // Sayfa açılışları: önce ağ, yoksa önbellekteki uygulama (tek sayfa; ?share=, ?join= gibi parametreler tarayıcıda okunur).
  if (req.mode === "navigate" && url.origin === SCOPE.origin && url.pathname.startsWith(INDEX)) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok && url.pathname === INDEX) {
            const copy = res.clone();
            caches.open(APP_CACHE).then((c) => c.put(INDEX, copy));
          }
          return res;
        })
        .catch(async () => (await caches.match(req, { ignoreSearch: true })) || (await caches.match(INDEX)) || Response.error()),
    );
    return;
  }

  // Uygulama dosyaları (JS, CSS, bayraklar, ülke sınırları): önbellekten hızlı, arkada tazele.
  if (url.origin === SCOPE.origin && url.pathname.startsWith(INDEX)) {
    event.respondWith(staleWhileRevalidate(req, APP_CACHE));
    return;
  }

  // Harita stili, yazı tipleri, simgeler ve vektör parçaları (OpenFreeMap).
  if (isMapAsset(url)) {
    event.respondWith(
      staleWhileRevalidate(req, TILE_CACHE).finally(() => {
        if (++putsSinceTrim > 200) {
          putsSinceTrim = 0;
          trimTiles();
        }
      }),
    );
  }
  // Supabase, yer arama vb. her zaman ağdan gider.
});

async function staleWhileRevalidate(req, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(req);
  const net = fetch(req)
    .then((res) => {
      if (res.ok) cache.put(req, res.clone()).catch(() => {});
      return res;
    })
    .catch(() => null);
  if (hit) return hit;
  const res = await net;
  return res || Response.error();
}
