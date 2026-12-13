import "server-only"

import { getSession } from "@/server/auth/session"
import { consumeRateLimit, RATE_LIMITS } from "@/server/security/rate-limit"

type Guarded =
  | { ok: true; session: NonNullable<Awaited<ReturnType<typeof getSession>>> }
  | { ok: false; response: Response }

export const EXPORT_LIMIT_ERROR =
  "Você já baixou muitos arquivos na última hora. Espere um pouco e tente de novo."

const error = (status: number, message: string, headers?: HeadersInit) =>
  Response.json({ error: message }, { status, headers })

/**
 * Every export Route Handler starts here: valid session (the proxy skips /api), then the export
 * rate limit. Data is always read for `session.user.id`, never for an id sent by the client.
 */
export async function guardExport(kind: "export" | "dataExport"): Promise<Guarded> {
  const session = await getSession()
  if (!session) {
    return { ok: false, response: error(401, "Sua sessão terminou. Entre de novo para baixar.") }
  }
  const limit = await consumeRateLimit(`${kind}:${session.user.id}`, RATE_LIMITS[kind])
  if (!limit.allowed) {
    return {
      ok: false,
      response: error(429, EXPORT_LIMIT_ERROR, { "Retry-After": String(limit.retryAfter) }),
    }
  }
  return { ok: true, session }
}

/** Download headers: private, never cached, never sniffed. */
export function downloadHeaders(contentType: string, disposition: string): HeadersInit {
  return {
    "Content-Type": contentType,
    "Content-Disposition": disposition,
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  }
}
