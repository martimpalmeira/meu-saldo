import { getSessionCookie } from "better-auth/cookies"
import { type NextRequest, NextResponse } from "next/server"
import { buildCsp } from "@/lib/csp"
import { isProtectedPath } from "@/lib/routes"

/**
 * Runs before every page request:
 * 1. Per-request nonce + Content-Security-Policy (Next.js applies the nonce to its scripts).
 * 2. Optimistic auth gate: no session cookie on a protected page -> /entrar.
 *    This only checks that a cookie exists; pages and actions still validate the session.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl

  if (isProtectedPath(pathname) && !getSessionCookie(request)) {
    const login = new URL("/entrar", request.url)
    login.searchParams.set("next", `${pathname}${search}`)
    return NextResponse.redirect(login)
  }

  const nonce = Buffer.from(crypto.randomUUID()).toString("base64")
  const csp = buildCsp({
    nonce,
    dev: process.env.NODE_ENV === "development",
    https: request.nextUrl.protocol === "https:",
  })

  const requestHeaders = new Headers(request.headers)
  requestHeaders.set("x-nonce", nonce)
  requestHeaders.set("Content-Security-Policy", csp)

  const response = NextResponse.next({ request: { headers: requestHeaders } })
  response.headers.set("Content-Security-Policy", csp)
  return response
}

export const config = {
  matcher: [
    {
      source:
        "/((?!api|_next/static|_next/image|icons/|splash/|serwist/|icon.svg|apple-icon|manifest.webmanifest|logo.svg|robots.txt|sitemap.xml).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
}
