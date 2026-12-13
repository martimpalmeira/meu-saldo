import "server-only"

import { cookies, headers } from "next/headers"
import { redirect } from "next/navigation"
import { cache } from "react"
import { auth } from "./index"

/**
 * Request headers with the cookie header rebuilt from `cookies()`.
 * After a Server Action rotates the session (2FA on/off, password change), Next re-renders the
 * page in the same response: `headers()` still holds the old, deleted token while `cookies()`
 * already reflects the new one.
 */
async function currentRequestHeaders() {
  const merged = new Headers(await headers())
  const jar = (await cookies()).toString()
  if (jar) merged.set("cookie", jar)
  else merged.delete("cookie")
  return merged
}

/** Current session (validated against the database), memoized per request. */
export const getSession = cache(async () => {
  return auth.api.getSession({ headers: await currentRequestHeaders() })
})

/**
 * Returns the signed-in user or redirects to the login page.
 * Use in every protected page, Server Action and Route Handler: the proxy check is only optimistic.
 */
export async function requireSession() {
  const session = await getSession()
  if (!session) redirect("/entrar")
  return session
}

/** For auth pages: sends signed-in users straight to the app. */
export async function redirectIfSignedIn(to: "/inicio" = "/inicio") {
  const session = await getSession()
  if (session) redirect(to)
}
