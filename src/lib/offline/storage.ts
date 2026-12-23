import type { OfflineSnapshot, WaitingEntry } from "./protocol"

/*
 * IndexedDB with only two things (see docs/SECURITY.md): the entries waiting to be sent, which
 * leave as soon as the server confirms them, and the names the offline form needs, erased on
 * sign-out. Used by the page and by the service worker.
 */

const DB_NAME = "meu-saldo-offline"
const ENTRIES = "entries"
const SNAPSHOT = "snapshot"
const CURRENT = "current"

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore(ENTRIES, { keyPath: "clientId" })
      request.result.createObjectStore(SNAPSHOT)
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error("IndexedDB unavailable"))
  })
}

/** Runs one request and waits for its transaction to be durable (not only accepted). */
async function run<T>(
  store: string,
  mode: IDBTransactionMode,
  work: (s: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await open()
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(store, mode)
      const request = work(tx.objectStore(store))
      tx.oncomplete = () => resolve(request.result)
      tx.onabort = tx.onerror = () => reject(tx.error ?? new Error("IndexedDB failed"))
    })
  } finally {
    db.close()
  }
}

/** The user's waiting entries, oldest first. Another user's entries are never returned. */
export async function listEntries(userId: string): Promise<WaitingEntry[]> {
  const all = (await run(ENTRIES, "readonly", (s) => s.getAll())) as WaitingEntry[]
  return all.filter((e) => e.userId === userId).sort((a, b) => a.createdAt - b.createdAt)
}

export async function putEntry(entry: WaitingEntry) {
  await run(ENTRIES, "readwrite", (s) => s.put(entry))
}

export async function getEntry(clientId: string) {
  return (await run(ENTRIES, "readonly", (s) => s.get(clientId))) as WaitingEntry | undefined
}

export async function deleteEntry(clientId: string) {
  await run(ENTRIES, "readwrite", (s) => s.delete(clientId))
}

export async function readSnapshot() {
  return (await run(SNAPSHOT, "readonly", (s) => s.get(CURRENT))) as OfflineSnapshot | undefined
}

export async function saveSnapshot(snapshot: OfflineSnapshot) {
  await run(SNAPSHOT, "readwrite", (s) => s.put(snapshot, CURRENT))
}

export async function clearSnapshot() {
  await run(SNAPSHOT, "readwrite", (s) => s.delete(CURRENT))
}
