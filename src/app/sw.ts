/// <reference lib="esnext" />
/// <reference lib="webworker" />
import {
  CacheFirst,
  ExpirationPlugin,
  NetworkOnly,
  type PrecacheEntry,
  type RuntimeCaching,
  Serwist,
  type SerwistGlobalConfig,
  StaleWhileRevalidate,
} from "serwist"
import { OUTBOX } from "@/lib/offline/protocol"
import { offlineScripts } from "@/lib/offline/scripts"
import { announce, sendWaiting } from "@/lib/offline/send"
import { readSnapshot } from "@/lib/offline/storage"

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined
  }
}

declare const self: ServiceWorkerGlobalScope

const OFFLINE_URL = "/offline"
/** JavaScript of the offline page. Its own cache: it must not expire like the others. */
const OFFLINE_CACHE = "offline-page"

/**
 * Privacy first: only static, content-hashed or public files are cached. Pages, RSC payloads and
 * /api responses carry financial data, so they always go to the network and are never stored
 * in this cache (they would survive a sign-out on a shared phone). Offline navigations get the
 * offline page instead, which can record transactions (see lib/offline/storage.ts for the little
 * that is kept on the device for it).
 */
const nextStatic = new CacheFirst({
  cacheName: "next-static",
  plugins: [new ExpirationPlugin({ maxEntries: 256, maxAgeSeconds: 30 * 24 * 60 * 60 })],
})

const runtimeCaching: RuntimeCaching[] = [
  {
    matcher: ({ sameOrigin, url }) => sameOrigin && url.pathname.startsWith("/_next/static/"),
    handler: async (params) =>
      (await caches.match(params.request, { cacheName: OFFLINE_CACHE, ignoreSearch: true })) ??
      nextStatic.handle(params),
  },
  {
    matcher: ({ sameOrigin, url }) =>
      sameOrigin &&
      (url.pathname.startsWith("/icons/") ||
        /\.(?:svg|png|ico|webp|woff2?)$/i.test(url.pathname)) &&
      !url.pathname.startsWith("/api/"),
    handler: new StaleWhileRevalidate({
      cacheName: "static-assets",
      plugins: [new ExpirationPlugin({ maxEntries: 64, maxAgeSeconds: 30 * 24 * 60 * 60 })],
    }),
  },
  // Everything else (pages, RSC, API, auth): network only, never cached.
  { matcher: () => true, handler: new NetworkOnly() },
]

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  // Safe to activate at once: no page is cached, and static files are content-hashed.
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching,
  fallbacks: {
    entries: [{ url: OFFLINE_URL, matcher: ({ request }) => request.destination === "document" }],
  },
})

/** Keeps the offline page's scripts, and only those of the current version. */
async function storeOfflineScripts(html: string, { prune }: { prune: boolean }) {
  const wanted = offlineScripts(html)
  const cache = await caches.open(OFFLINE_CACHE)
  await Promise.all(
    wanted.map(async (url) => {
      if (!(await cache.match(url))) await cache.add(url)
    }),
  )
  if (!prune) return
  for (const request of await cache.keys()) {
    const { pathname, search } = new URL(request.url)
    if (!wanted.includes(pathname + search)) await cache.delete(request)
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const page = await fetch(OFFLINE_URL)
      if (page.ok) await storeOfflineScripts(await page.text(), { prune: false })
    })(),
  )
})

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const page = await serwist.matchPrecache(OFFLINE_URL)
      if (page) await storeOfflineScripts(await page.text(), { prune: true })
    })().catch(() => undefined),
  )
})

/**
 * Background Sync (Android/Chrome): sends the waiting entries even with the app closed. Failing
 * makes the browser try again later. After a sign-out there is no snapshot and nothing is sent.
 */
self.addEventListener("sync", ((event: ExtendableEvent & { tag: string }) => {
  if (event.tag !== OUTBOX) return
  event.waitUntil(
    (async () => {
      const snapshot = await readSnapshot()
      if (!snapshot) return
      const outcome = await sendWaiting(snapshot.userId)
      if (outcome.sent > 0 || outcome.rejected > 0) announce(outcome)
      if (outcome.stopped === "offline" || outcome.stopped === "later") throw new Error("retry")
    })(),
  )
}) as EventListener)

serwist.addEventListeners()
