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

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined
  }
}

declare const self: ServiceWorkerGlobalScope

const OFFLINE_URL = "/offline"

/**
 * Privacy first: only static, content-hashed or public files are cached. Pages, RSC payloads and
 * /api responses carry financial data, so they always go to the network and are never stored
 * on the device (they would survive a sign-out on a shared phone). Offline navigations get the
 * friendly offline page instead.
 */
const runtimeCaching: RuntimeCaching[] = [
  {
    matcher: ({ sameOrigin, url }) => sameOrigin && url.pathname.startsWith("/_next/static/"),
    handler: new CacheFirst({
      cacheName: "next-static",
      plugins: [new ExpirationPlugin({ maxEntries: 256, maxAgeSeconds: 30 * 24 * 60 * 60 })],
    }),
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

serwist.addEventListeners()
