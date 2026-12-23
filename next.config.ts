import { withSerwist } from "@serwist/turbopack"
import type { NextConfig } from "next"

// Validates environment variables at build/dev start: missing required vars fail fast.
import "./src/lib/env"

/** Static security headers for every response. The CSP (with nonce) is set in src/proxy.ts. */
const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
]

const nextConfig: NextConfig = {
  // Cache Components / PPR are off on purpose: a nonce-based CSP (spec 9) needs every page to be
  // rendered per request, and the Next.js docs list PPR as incompatible with nonces.
  typedRoutes: true,
  poweredByHeader: false,
  // The report PDF reads the brand font from disk (src/server/reports/pdf/theme.ts).
  outputFileTracingIncludes: {
    "/api/relatorios/pdf": [
      "./node_modules/@fontsource/plus-jakarta-sans/files/plus-jakarta-sans-latin-*-normal.woff",
    ],
  },
  reactStrictMode: true,
  experimental: {
    // Going back to a page seen a moment ago is instant. Any change made in the app clears this
    // cache (revalidatePath / router.refresh), and so does coming back to the app after a while
    // (components/offline/connection-status.tsx), for changes made on another device.
    staleTimes: { dynamic: 30, static: 180 },
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }]
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
}

// Serwist (PWA): keeps esbuild out of the server bundle; the worker is served by app/serwist.
export default withSerwist(nextConfig)
