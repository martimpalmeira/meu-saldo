import type { NextRequest } from "next/server"
import { env } from "@/lib/env"
import { purgeOldSecurityEvents } from "@/server/data/audit-log"
import { closeDueInvoices } from "@/server/data/credit-cards"
import { checkAllInvoiceDueAlerts } from "@/server/data/notifications"
import { generateDueRecurrences } from "@/server/data/recurrences"
import { purgeOldClientRequests } from "@/server/data/transactions"
import { isCronAuthorized } from "@/server/security/cron"

/**
 * Daily job (Vercel Cron, see vercel.json). Every step is idempotent, so running it twice in a
 * day changes nothing: recurring occurrences are unique per rule and date (spec 6.4), invoices
 * only move from open to closed and notifications are unique per alert (dedupeKey).
 */
export async function GET(request: NextRequest) {
  if (!isCronAuthorized(request.headers.get("authorization"), env.CRON_SECRET)) {
    return Response.json({ error: "unauthorized" }, { status: 401 })
  }
  const createdOccurrences = await generateDueRecurrences()
  const closedInvoices = await closeDueInvoices()
  const invoiceAlerts = await checkAllInvoiceDueAlerts()
  const purgedSecurityEvents = await purgeOldSecurityEvents()
  const purgedClientRequests = await purgeOldClientRequests()
  return Response.json({
    createdOccurrences,
    closedInvoices,
    invoiceAlerts,
    purgedSecurityEvents,
    purgedClientRequests,
  })
}
