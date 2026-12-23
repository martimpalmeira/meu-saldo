import type { TransactionInput } from "@/lib/validators/transactions"

/*
 * Types shared by the page, the service worker and POST /api/lancamentos.
 * Type-only imports here: the service worker bundle must stay small.
 */

/** Names the offline form needs. No balances, amounts or past descriptions. */
export type OfflineFormData = {
  today: string
  timezone: string
  accounts: { id: string; name: string; icon: string; color: number; archived: boolean }[]
  cards: { id: string; name: string; closingDay: number; dueDay: number; archived: boolean }[]
  categories: {
    id: string
    name: string
    kind: "expense" | "income"
    icon: string
    color: number
    parentId: string | null
    archived: boolean
  }[]
  lastAccountId: string | null
  lastCardId: string | null
}

/** Who is signed in on this device, and the names for the offline form. One per device. */
export type OfflineSnapshot = { userId: string; data: OfflineFormData }

/** A transaction made on the device and not confirmed by the server yet. */
export type WaitingEntry = {
  clientId: string
  userId: string
  createdAt: number
  values: TransactionInput
  /** Set when the server refused it: it stops being sent until the user fixes or deletes it. */
  error: string | null
}

export type OfflineSyncResult =
  | { clientId: string; status: "saved" | "retry" }
  | { clientId: string; status: "rejected"; error: string }

/** Background Sync tag, lock and BroadcastChannel name. */
export const OUTBOX = "meu-saldo-outbox"
