import { newTransactionSchema, offlineBatchSchema } from "@/lib/validators/transactions"
import { GENERIC_ERROR } from "@/lib/auth-errors"
import type { OfflineSyncResult } from "@/lib/offline/protocol"
import { failure, invalidInput } from "@/server/actions/result"
import { getSession } from "@/server/auth/session"
import { checkBudgetAlertsAfterChange } from "@/server/data/budgets"
import { getTransactionFormData } from "@/server/data/transaction-form"
import { createTransaction } from "@/server/data/transactions"
import { consumeRateLimit, RATE_LIMITS } from "@/server/security/rate-limit"

const MAX_BODY_BYTES = 256 * 1024

const reply = (status: number, body: object, headers: HeadersInit = {}) =>
  Response.json(body, { status, headers: { "Cache-Control": "private, no-store", ...headers } })

/** Route Handlers have no built-in CSRF check like Server Actions: same comparison here. */
function isSameOrigin(request: Request) {
  const origin = request.headers.get("origin")
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host")
  try {
    return origin !== null && host !== null && new URL(origin).host === host
  } catch {
    return false
  }
}

/**
 * What the quick-add form needs (accounts, cards, categories, previous descriptions). A plain GET
 * instead of a Server Action: it runs in parallel with navigations and can load ahead of time.
 */
export async function GET() {
  const session = await getSession()
  if (!session) return reply(401, { error: "signed-out" })
  return reply(200, await getTransactionFormData(session.user.id))
}

/**
 * Saves the entries made without internet (sent by the page or by the service worker).
 * A Route Handler, not a Server Action: its address does not change between deploys, so an old
 * page still open can send, and the service worker can call it.
 *
 * Each entry is validated and saved on its own and gets its own answer: "saved" (now or before:
 * the clientId makes repeats harmless), "rejected" (the user has to fix it) or "retry".
 */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return reply(403, { error: "forbidden" })
  const session = await getSession()
  if (!session) return reply(401, { error: "signed-out" })
  const userId = session.user.id

  const limit = await consumeRateLimit(`offline-sync:${userId}`, RATE_LIMITS.offlineSync)
  if (!limit.allowed) {
    return reply(429, { error: "too-many" }, { "Retry-After": String(limit.retryAfter) })
  }

  const text = await request.text()
  if (text.length > MAX_BODY_BYTES) return reply(413, { error: "too-large" })
  let body: unknown
  try {
    body = JSON.parse(text)
  } catch {
    return reply(400, { error: "invalid" })
  }
  const batch = offlineBatchSchema.safeParse(body)
  if (!batch.success) return reply(400, { error: "invalid" })
  // Someone else signed in on this device: their account must not receive these entries.
  if (batch.data.userId !== userId) return reply(409, { error: "other-user" })

  const results: OfflineSyncResult[] = []
  // One at a time, in the order they were made.
  for (const { clientId, values } of batch.data.entries) {
    const parsed = newTransactionSchema.safeParse(values)
    if (!parsed.success) {
      const answer = invalidInput(parsed.error)
      results.push({
        clientId,
        status: "rejected",
        error: answer.ok ? GENERIC_ERROR : answer.error,
      })
      continue
    }
    try {
      await createTransaction(userId, parsed.data, clientId)
      results.push({ clientId, status: "saved" })
    } catch (cause) {
      // Known problems come with a message (e.g. the account was archived meanwhile); anything
      // unexpected (database unavailable...) keeps the entry waiting for the next attempt.
      const answer = failure(cause)
      results.push(
        answer.ok || answer.error === GENERIC_ERROR
          ? { clientId, status: "retry" }
          : { clientId, status: "rejected", error: answer.error },
      )
    }
  }
  if (results.some((r) => r.status === "saved")) await checkBudgetAlertsAfterChange(userId)
  return reply(200, { results })
}
