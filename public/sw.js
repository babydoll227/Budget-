/* Keel service worker
   - Versioned cache: VERSION is stamped by scripts/build-config.mjs on every deploy.
   - Navigations / index.html: network-first (always fresh when online), cached copy offline.
   - Same-origin static assets: cache-first.
   - Never touches Supabase (*.supabase.co), any other origin, or non-GET requests.
   - Never calls skipWaiting() by itself: the page asks (SKIP_WAITING) when the user taps
     "Update ready" or when the app is backgrounded / reopened. */
const VERSION = "__BUILD_VERSION__";
const CACHE = "keel-v2.5-pro-2.1.0-" + VERSION;   // v2.5 = Keel Pro (2.1.0); prefix bump forces a fresh cache
const PRECACHE = [
  "/", "/app.js", "/app.css", "/config.js", "/vendor/chart.umd.min.js", "/vendor/supabase.js",
  "/manifest.webmanifest", "/favicon.svg", "/icon-192.png", "/icon-512.png", "/icon-maskable-192.png",
  "/icon-maskable-512.png", "/apple-touch-icon.png", "/privacy.html", "/terms.html", "/security.html",
  "/support.html", "/404.html", "/legal.css", "/legal.js", "/vendor/jspdf.umd.min.js"
];

// Some hosts redirect /page.html -> /page. A redirected response can't answer a navigation, so store a clean copy.
async function clean(res) {
  if (!res || !res.redirected) return res;
  const body = await res.blob();
  return new Response(body, { status: res.status, statusText: res.statusText, headers: res.headers });
}

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all(PRECACHE.map(async url => {
      try {
        const res = await fetch(new Request(url, { cache: "reload" }));
        if (res.ok) await cache.put(url, await clean(res));
      } catch (e) { /* one missing file must not block the update */ }
    }));
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener("message", event => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

const isShell = url => url.pathname === "/" || url.pathname === "/index.html";

self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;                                  // never cache writes
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;                   // Supabase API/auth/realtime and all third parties go straight to the network
  if (/(^|\.)supabase\.co$/i.test(url.hostname)) return;             // belt and braces
  if (url.pathname === "/sw.js" || url.pathname.startsWith("/.well-known/")) return;
  if (req.mode === "navigate" || req.destination === "document") { event.respondWith(networkFirst(req, url)); return; }
  event.respondWith(cacheFirst(req, url));
});

async function networkFirst(req, url) {
  const cache = await caches.open(CACHE);
  try {
    const res = await fetch(req);
    if (res.ok && res.type === "basic") cache.put(isShell(url) ? "/" : url.pathname, await clean(res.clone())).catch(() => {});
    return res;
  } catch (e) {
    const hit = (isShell(url) && await cache.match("/")) || await cache.match(url.pathname) ||
      await cache.match(url.pathname.replace(/\/$/, "") + ".html") || await cache.match("/");
    return hit || new Response("You're offline.", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }
}

async function cacheFirst(req, url) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req) || await cache.match(url.pathname);
  if (hit) return hit;
  try {
    const res = await fetch(req);
    if (res.ok && res.type === "basic") cache.put(req, res.clone()).catch(() => {});
    return res;
  } catch (e) {
    return new Response("", { status: 504 });
  }
}
