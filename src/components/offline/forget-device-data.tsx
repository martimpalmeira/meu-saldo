"use client"

import { useEffect } from "react"
import { clearSnapshot, deleteEntry, listEntries, readSnapshot } from "@/lib/offline/storage"

/** After deleting the account: erases what this device kept for the offline form. */
export function ForgetDeviceData() {
  useEffect(() => {
    void (async () => {
      const snapshot = await readSnapshot()
      if (!snapshot) return
      for (const entry of await listEntries(snapshot.userId)) await deleteEntry(entry.clientId)
      await clearSnapshot()
    })().catch(() => undefined)
  }, [])
  return null
}
