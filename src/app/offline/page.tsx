import type { Metadata } from "next"
import { OfflineScreen } from "@/components/offline/offline-screen"

export const metadata: Metadata = { title: "Sem conexão", robots: { index: false } }

/**
 * Precached by the service worker, with its JavaScript, and shown for any page opened without
 * internet: the user can still record transactions. The HTML itself has no personal data.
 */
export default function OfflinePage() {
  return <OfflineScreen />
}
