import { useSyncExternalStore } from "react"
import { unstable_rethrow } from "next/navigation"
import type { TransactionInput } from "@/lib/validators/transactions"
import { createTransactionAction } from "@/server/actions/transactions"
import { OUTBOX, type WaitingEntry } from "./protocol"
import { announce, sendWaiting, type SendOutcome, withOutboxLock } from "./send"
import { deleteEntry, getEntry, listEntries, putEntry } from "./storage"

/*
 * Client-side state of the entries waiting for the internet. The truth is in IndexedDB; this
 * keeps the open page in sync with it (including changes made by other tabs and by the service
 * worker, announced on a BroadcastChannel).
 */

let userId: string | null = null
let entries: WaitingEntry[] = []
const EMPTY: WaitingEntry[] = []
const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

async function reload() {
  if (!userId) return
  try {
    entries = await listEntries(userId)
  } catch {
    // Storage blocked (e.g. some private windows): the app works, without offline entries.
    entries = EMPTY
  }
  for (const listener of listeners) listener()
}

export function useWaitingEntries() {
  return useSyncExternalStore(
    subscribe,
    () => entries,
    () => EMPTY,
  )
}

function subscribeOnline(listener: () => void) {
  window.addEventListener("online", listener)
  window.addEventListener("offline", listener)
  return () => {
    window.removeEventListener("online", listener)
    window.removeEventListener("offline", listener)
  }
}

export function useOnline() {
  return useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  )
}

/** Sends what is waiting; the result reaches every open page through `startOutbox`. */
export async function sendNow(): Promise<SendOutcome | null> {
  if (!userId || !navigator.onLine) return null
  try {
    const outcome = await sendWaiting(userId)
    if (outcome.sent > 0 || outcome.rejected > 0) announce(outcome)
    return outcome
  } catch {
    return null
  }
}

const RETRY_EVERY_MS = 30_000

/**
 * Keeps sending while the page is open: now, when the connection returns, when the user comes
 * back to the app and every 30 s while something waits. Returns the cleanup.
 */
export function startOutbox(currentUserId: string, onOutcome: (outcome: SendOutcome) => void) {
  userId = currentUserId
  const send = () => void sendNow()
  const onVisible = () => {
    if (document.visibilityState === "visible") send()
  }
  const channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(OUTBOX)
  if (channel) {
    channel.onmessage = (event: MessageEvent<SendOutcome | null>) => {
      void reload().then(() => {
        if (event.data) onOutcome(event.data)
      })
    }
  }
  void reload().then(send)
  window.addEventListener("online", send)
  document.addEventListener("visibilitychange", onVisible)
  const timer = setInterval(() => {
    if (entries.some((e) => e.error === null)) send()
  }, RETRY_EVERY_MS)
  return () => {
    window.removeEventListener("online", send)
    document.removeEventListener("visibilitychange", onVisible)
    clearInterval(timer)
    channel?.close()
  }
}

/** Random UUID v4. `crypto.randomUUID` only exists on HTTPS and localhost. */
export function newClientId() {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID()
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6]! & 0x0f) | 0x40
  b[8] = (b[8]! & 0x3f) | 0x80
  const hex = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("")
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5")
}

/** Asks the browser to send even with the app closed, where supported (Android/Chrome). */
function requestBackgroundSync() {
  if (!("serviceWorker" in navigator)) return
  void navigator.serviceWorker.ready
    .then((registration) =>
      (
        registration as ServiceWorkerRegistration & {
          sync?: { register: (tag: string) => Promise<void> }
        }
      ).sync?.register(OUTBOX),
    )
    .catch(() => undefined)
}

/** Keeps an entry on the device until the server confirms it. Throws if it cannot be stored. */
export async function addWaiting(
  owner: string,
  values: TransactionInput,
  clientId: string = newClientId(),
) {
  await putEntry({ clientId, userId: owner, createdAt: Date.now(), values, error: null })
  await reload()
  announce()
  requestBackgroundSync()
  void sendNow()
  return clientId
}

/** Replaces an entry the server refused with the corrected values and sends it again. */
export async function correctWaiting(entry: WaitingEntry, values: TransactionInput) {
  await putEntry({ ...entry, values, error: null })
  await reload()
  announce()
  requestBackgroundSync()
  void sendNow()
}

/** Deletes a waiting entry. False when it was already sent (then it is in the app's list). */
export async function discardWaiting(clientId: string) {
  // Waits for a send in progress, whose answer may be about this entry.
  const removed = await withOutboxLock(
    async () => {
      if (!(await getEntry(clientId))) return false
      await deleteEntry(clientId)
      return true
    },
    { wait: true },
  )
  await reload()
  announce()
  return removed === true
}

export type CreateOutcome =
  | { status: "saved"; ids: string[] }
  | { status: "waiting"; clientId: string }
  | { status: "error"; error: string }

const ANSWER_TIMEOUT_MS = 10_000
const NOT_STORED =
  "Você está sem internet e este navegador não deixou guardar o lançamento. Tente de novo quando a conexão voltar."

/**
 * Saves a new transaction. With no connection (or no answer in 10 s) it stays on the device,
 * waiting. The same `clientId` goes in both attempts, so if the first one did reach the server
 * the second creates nothing.
 */
export async function createOrWait(
  owner: string,
  values: TransactionInput,
): Promise<CreateOutcome> {
  const clientId = newClientId()
  const wait = async (): Promise<CreateOutcome> => {
    try {
      await addWaiting(owner, values, clientId)
      return { status: "waiting", clientId }
    } catch {
      return { status: "error", error: NOT_STORED }
    }
  }
  if (!navigator.onLine) return wait()

  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const result = await Promise.race([
      createTransactionAction({ ...values, clientId }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("timeout")), ANSWER_TIMEOUT_MS)
      }),
    ])
    return result.ok
      ? { status: "saved", ids: result.data.ids }
      : { status: "error", error: result.error }
  } catch (error) {
    // Also when the session ended: the entry is kept and goes after the next sign-in.
    const outcome = await wait()
    unstable_rethrow(error)
    return outcome
  } finally {
    clearTimeout(timer)
  }
}
