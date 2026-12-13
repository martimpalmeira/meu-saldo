/** Builds the Content-Security-Policy header (spec 9). Pure, so it can be unit tested. */
export function buildCsp({ nonce, dev, https }: { nonce: string; dev: boolean; https: boolean }) {
  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    // 'strict-dynamic' lets nonce'd Next.js scripts load their chunks; no inline script without nonce.
    "script-src": [
      "'self'",
      `'nonce-${nonce}'`,
      "'strict-dynamic'",
      ...(dev ? ["'unsafe-eval'"] : []),
    ],
    // Inline style *attributes* (Radix positioning, CSS variables) cannot carry a nonce.
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": ["'self'", "data:", "blob:", "https://lh3.googleusercontent.com"],
    "font-src": ["'self'", "data:"],
    "connect-src": ["'self'", ...(dev ? ["ws:", "wss:"] : [])],
    "manifest-src": ["'self'"],
    "worker-src": ["'self'", "blob:"],
    "frame-src": ["'none'"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
  }
  const parts = Object.entries(directives).map(([k, v]) => `${k} ${v.join(" ")}`)
  if (https) parts.push("upgrade-insecure-requests")
  return parts.join("; ")
}
