/**
 * Keeps the Punch List app on this device, so it opens with no connection
 * (SCRUM-85, FR-7.1). Registered by ServiceWorkerAppShell, in server mode only.
 *
 * ===========================================================================
 * DELIBERATELY DUMB
 * ===========================================================================
 * This file keeps copies of answers and hands them back when the network
 * fails. It never decides anything about the work: which changes wait, what
 * a sheet looks like with them, and whether the server's copy wins all live in
 * web/src/domain/offline, where they can be tested. Writes pass straight
 * through — a change the server never heard is the domain's to keep.
 *
 *   the app (navigations, scripts,   network first; the last copy when the
 *   styles, the pdf.js worker)       network fails
 *   reads from /api                  the same — and a 502/503/504 from a
 *                                    proxy counts as the network failing
 *   drawings and photos              kept the first time; never change by id
 *   markups, items, seals, health    never kept: the domain keeps its own
 *                                    copies, current with every write here,
 *                                    and a stale one here would hide them
 *
 * Signing in, registering or signing out, or any 401, forgets every kept
 * answer from /api, so the next person on a shared iPad never sees them.
 */
const VERSION = 'v1';
const SHELL = `punchlist-shell-${VERSION}`;
const API = `punchlist-api-${VERSION}`;
const FILES = `punchlist-files-${VERSION}`;
const KEEP = [SHELL, API, FILES];

const NEVER_KEPT = [
  /^\/api\/sheets\/[^/]+\/annotations$/,
  /^\/api\/projects\/[^/]+\/items$/,
  /^\/api\/exports\/sealed$/,
  /^\/api\/health$/,
];
const UNCHANGING = [/^\/api\/media\/[^/]+$/, /^\/api\/projects\/[^/]+\/documents\/[^/]+$/];
const SESSION_CHANGES = /^\/api\/auth\/(login|logout|register)$/;
const GATEWAY_FOR_A_DEAD_SERVER = new Set([502, 503, 504]);

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL)
      .then((cache) => cache.add('/'))
      .catch(() => {})
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (name.startsWith('punchlist-') && !KEEP.includes(name)) await caches.delete(name);
      }
      await self.clients.claim();
    })(),
  );
});

// The page sends what it loaded before this worker took over (see
// ServiceWorkerAppShell), so even the first visit opens offline.
self.addEventListener('message', (event) => {
  if (event.data?.type !== 'keep' || !Array.isArray(event.data.urls)) return;
  event.waitUntil(keepAll(event.data.urls));
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  const path = url.pathname;

  if (request.method !== 'GET') {
    if (SESSION_CHANGES.test(path)) event.respondWith(forgetAfter(request, path.endsWith('/logout')));
    return;
  }
  // A range is part of a file; keeping it would hand back the part as the whole.
  if (request.headers.has('range')) return;

  if (path.startsWith('/api/')) {
    if (NEVER_KEPT.some((pattern) => pattern.test(path))) return;
    if (UNCHANGING.some((pattern) => pattern.test(path))) {
      event.respondWith(keptFirst(event, FILES));
      return;
    }
    event.respondWith(networkFirst(event, API));
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(page(event));
    return;
  }
  event.respondWith(networkFirst(event, SHELL));
});

/** The network's answer, kept; the kept one when the network fails. */
async function networkFirst(event, cacheName) {
  const { request } = event;
  const cache = await caches.open(cacheName);
  let response;
  try {
    response = await fetch(request);
  } catch {
    return (await cache.match(request)) ?? Response.error();
  }
  if (GATEWAY_FOR_A_DEAD_SERVER.has(response.status)) return (await cache.match(request)) ?? response;
  if (response.status === 401) {
    event.waitUntil(forgetApi());
  } else if (response.ok && response.type === 'basic') {
    event.waitUntil(put(cache, request, response.clone()));
  }
  return response;
}

/** What never changes once it exists: the kept copy, or the network's, kept. */
async function keptFirst(event, cacheName) {
  const { request } = event;
  const cache = await caches.open(cacheName);
  const kept = await cache.match(request);
  if (kept) return kept;
  const response = await fetch(request);
  if (response.ok && response.type === 'basic') event.waitUntil(put(cache, request, response.clone()));
  return response;
}

/**
 * The app is one page: whichever address was opened, offline it is the kept
 * `/`. Deployed, the same server answers for the page and for /api, so a dead
 * one shows up here as the proxy's 502 rather than a failed fetch — and the
 * kept app is still the better answer.
 */
async function page(event) {
  const cache = await caches.open(SHELL);
  let response;
  try {
    response = await fetch(event.request);
  } catch {
    return (await cache.match('/')) ?? Response.error();
  }
  if (GATEWAY_FOR_A_DEAD_SERVER.has(response.status)) return (await cache.match('/')) ?? response;
  if (response.ok) event.waitUntil(put(cache, '/', response.clone()));
  return response;
}

/**
 * A different person may be about to use the device. Signing out forgets
 * even when the server could not be told — the person asked to be signed out
 * of this device, and that is the part this worker can do.
 */
async function forgetAfter(request, always) {
  try {
    const response = await fetch(request);
    if (response.ok || always) await forgetApi();
    return response;
  } catch (error) {
    if (always) await forgetApi();
    throw error;
  }
}

async function forgetApi() {
  await caches.delete(API);
  await caches.delete(FILES);
}

async function keepAll(urls) {
  const cache = await caches.open(SHELL);
  await Promise.all(
    urls.map(async (url) => {
      try {
        if (await cache.match(url)) return;
        const response = await fetch(url, { credentials: 'same-origin' });
        if (response.ok && response.type === 'basic') await put(cache, url, response);
      } catch {
        // Not reachable now: it will be kept the next time the page asks for it.
      }
    }),
  );
}

async function put(cache, request, response) {
  try {
    await cache.put(request, response);
  } catch {
    // Full, or a response the cache will not take: the app still works
    // online, and the next answer is kept instead.
  }
}
