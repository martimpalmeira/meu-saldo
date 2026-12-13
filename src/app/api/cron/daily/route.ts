import type { NextRequest } from "next/server"
import { env } from "@/lib/env"
import { closeDueInvoices } from "@/server/data/credit-cards"
import { isCronAuthorized } from "@/server/security/cron"

/**
 * Daily job (Vercel Cron, see vercel.json). Every step is idempotent, so running it twice in a
 * day changes nothing. Fase 5 adds the recurring transactions here.
 */
export async function GET(request: NextRequest) {
  if (!isCronAuthorized(request.headers.get("authorization"), env.CRON_SECRET)) {
    return Response.json({ error: "unauthorized" }, { status: 401 })
  }
  const closedInvoices = await closeDueInvoices()
  return Response.json({ closedInvoices })
}
