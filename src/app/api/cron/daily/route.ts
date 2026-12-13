import type { NextRequest } from "next/server"
import { env } from "@/lib/env"
import { closeDueInvoices } from "@/server/data/credit-cards"
import { generateDueRecurrences } from "@/server/data/recurrences"
import { isCronAuthorized } from "@/server/security/cron"

/**
 * Daily job (Vercel Cron, see vercel.json). Every step is idempotent, so running it twice in a
 * day changes nothing: recurring occurrences are unique per rule and date (spec 6.4), and
 * invoices only move from open to closed.
 */
export async function GET(request: NextRequest) {
  if (!isCronAuthorized(request.headers.get("authorization"), env.CRON_SECRET)) {
    return Response.json({ error: "unauthorized" }, { status: 401 })
  }
  const createdOccurrences = await generateDueRecurrences()
  const closedInvoices = await closeDueInvoices()
  return Response.json({ createdOccurrences, closedInvoices })
}
