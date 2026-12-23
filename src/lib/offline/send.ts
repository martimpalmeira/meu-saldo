import { type OfflineSyncResult, OUTBOX } from "./protocol"
import { deleteEntry, getEntry, listEntries, putEntry } from "./storage"

/*
 * Sends the waiting entries. Used by the page and by the service worker (Background Sync), which
 * may run at the same time: a lock keeps one sender at a time and, whatever happens, the server
 * ignores an id it has already saved.
 */

const ENDPOINT = "/api/lancamentos"
const BATCH = 25
const TIMEOUT_MS = 20_000

export type SendOutcome = {
  sent: number
  rejected: number
  /**
   * Why it stopped with entries still waiting: no connection, server unavailable or asking to
   * slow down ("later"), session over, another account signed in, or another sender at work.
   */
  stopped: "offline" | "later" | "signed-out" | "other-user" | "busy" | null
}

/** Runs `work` alone among all tabs and the service worker. Null when someone else holds it. */
export async function withOutboxLock<T>(
  work: () => Promise<T>,
  { wait }: { wait: boolean },
): Promise<T | null> {
  if (!("locks" in navigator)) return work()
  return (await navigator.locks.request(OUTBOX, { ifAvailable: !wait }, (lock) =>
    lock ? work() : null,
  )) as T | null
}

/** Money travels as text: JSON has no integers this large. */
export const toJson = (value: unknown) =>
  JSON.stringify(value, (_key, v: unknown) => (typeof v === "bigint" ? v.toString() : v))

export async function sendWaiting(userId: string): Promise<SendOutcome> {
  const outcome: SendOutcome = { sent: 0, rejected: 0, stopped: null }
  const done = await withOutboxLock(
    async () => {
      for (;;) {
        const waiting = (await listEntries(userId)).filter((e) => e.error === null).slice(0, BATCH)
        if (waiting.length === 0) return outcome
        let response: Response
        try {
          response = await fetch(ENDPOINT, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: toJson({
              userId,
              entries: waiting.map(({ clientId, values }) => ({ clientId, values })),
            }),
            signal: AbortSignal.timeout(TIMEOUT_MS),
          })
        } catch {
          outcome.stopped = "offline"
          return outcome
        }
        if (!response.ok) {
          outcome.stopped =
            response.status === 401
              ? "signed-out"
              : response.status === 409
                ? "other-user"
                : "later"
          return outcome
        }
        const { results } = (await response.json()) as { results: OfflineSyncResult[] }
        let progress = false
        for (const result of results) {
          if (result.status === "retry") continue
          progress = true
          if (result.status === "rejected") {
            const entry = await getEntry(result.clientId)
            if (entry) await putEntry({ ...entry, error: result.error })
            outcome.rejected++
          } else {
            await deleteEntry(result.clientId)
            outcome.sent++
          }
        }
        if (!progress) {
          outcome.stopped = "later"
          return outcome
        }
      }
    },
    { wait: false },
  )
  return done ?? { ...outcome, stopped: "busy" }
}

/** Tells the open pages that the list changed. */
export function announce(outcome?: SendOutcome) {
  if (typeof BroadcastChannel === "undefined") return
  const channel = new BroadcastChannel(OUTBOX)
  channel.postMessage(outcome ?? null)
  channel.close()
}
