import type { NextRequest } from "next/server"
import { todayInTimeZone } from "@/lib/dates"
import { attachment, transactionsCsvName } from "@/lib/export/file-names"
import { parseReportPeriod, periodBounds } from "@/lib/report-period"
import { getPreferences } from "@/server/data/preferences"
import { syncRecurrences } from "@/server/data/recurrences"
import { buildTransactionsCsv } from "@/server/export/transactions-csv"
import { downloadHeaders, guardExport } from "@/server/export/guard"

/** CSV of the period's transactions (spec 8.4). Same period query string as /relatorios. */
export async function GET(request: NextRequest) {
  const guard = await guardExport("export")
  if (!guard.ok) return guard.response
  const userId = guard.session.user.id
  const prefs = await getPreferences(userId)
  const today = todayInTimeZone(prefs.timezone)
  await syncRecurrences(userId, today)
  const period = parseReportPeriod(Object.fromEntries(request.nextUrl.searchParams), today)
  const csv = await buildTransactionsCsv(userId, periodBounds(period))
  return new Response(csv, {
    headers: downloadHeaders("text/csv; charset=utf-8", attachment(transactionsCsvName(period))),
  })
}
