/* Stadiæ service worker.
 *
 * Purpose: let the installed web app start and run offline. Everything the
 * editor needs to draw diagrams (the PlantUML engine and Graphviz) is
 * embedded in stadiae.html itself, so caching that one file is enough for
 * the core application. Two optional extras come from the network and are
 * cached the first time they are used:
 *   - the Inter font (fonts.googleapis.com / fonts.gstatic.com)
 *   - the docx library used by "Export to Word" (unpkg.com)
 *
 * Strategy
 *   - stadiae.html (and other page navigations): network first, falling back
 *     to the cached copy. Online users always get the newest editor;
 *     offline users get the last one they loaded.
 *   - icons / manifest: cache first.
 *   - fonts and the docx library: stale-while-revalidate.
 *   - everything else (WebSocket to the MCP bridge, "load model from URL"
 *     fetches, other sites): not touched, goes straight to the network.
 *
 * To force every client to refresh the precached files, bump VERSION.
 */

const VERSION = "v1";
const SHELL_CACHE = `stadiae-shell-${VERSION}`;
const RUNTIME_CACHE = `stadiae-runtime-${VERSION}`;

// Relative to this file, so the app works at any path (site root or a subfolder).
const SHELL = [
  "./stadiae.html",
  "./manifest.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png",
  "./icons/stadiae-app.svg",
  "./icons/apple-touch-icon.png",
];

// Third-party hosts whose responses are worth keeping for offline use.
const RUNTIME_HOSTS = new Set([
  "fonts.googleapis.com",
  "fonts.gstatic.com",
  "unpkg.com",
]);

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((k) => k !== SHELL_CACHE && k !== RUNTIME_CACHE)
          .map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);

  if (url.origin === self.location.origin) {
    if (req.mode === "navigate") {
      event.respondWith(networkFirst(req));
    } else {
      event.respondWith(cacheFirst(req));
    }
    return;
  }

  if (RUNTIME_HOSTS.has(url.hostname)) {
    event.respondWith(staleWhileRevalidate(event, req));
  }
  // Anything else falls through to the browser's default handling.
});

async function networkFirst(req) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    const res = await fetch(req);
    if (res.ok) cache.put(req, res.clone());
    return res;
  } catch (err) {
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    // Offline and never loaded this page: fall back to the editor itself.
    const app = await cache.match("./stadiae.html");
    if (app) return app;
    throw err;
  }
}

async function cacheFirst(req) {
  const cache = await caches.open(SHELL_CACHE);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone());
  return res;
}

async function staleWhileRevalidate(event, req) {
  const cache = await caches.open(RUNTIME_CACHE);
  const hit = await cache.match(req);
  const refresh = fetch(req)
    .then((res) => {
      // Opaque (no-cors) responses have ok === false but are still usable.
      if (res.ok || res.type === "opaque") cache.put(req, res.clone());
      return res;
    })
    .catch(() => null);
  if (hit) {
    event.waitUntil(refresh); // update in the background
    return hit;
  }
  const res = await refresh;
  return res || Response.error();
}
