import type { NextRequest } from "next/server"
import { todayInTimeZone } from "@/lib/dates"
import { attachment, reportPdfName } from "@/lib/export/file-names"
import { parseReportPeriod } from "@/lib/report-period"
import { getPreferences } from "@/server/data/preferences"
import { syncRecurrences } from "@/server/data/recurrences"
import { downloadHeaders, guardExport } from "@/server/export/guard"
import { getReport } from "@/server/reports/report"

/** "13/12/2026 às 21:30" in the user's time zone. */
function generatedAt(timeZone: string, now = new Date()) {
  const parts = new Intl.DateTimeFormat("pt-BR", {
    timeZone,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now)
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value
  return `${get("day")}/${get("month")}/${get("year")} às ${get("hour")}:${get("minute")}`
}

/** Report PDF (spec 8.4), rendered on the server. Same period query string as /relatorios. */
export async function GET(request: NextRequest) {
  const guard = await guardExport("export")
  if (!guard.ok) return guard.response
  const { user } = guard.session
  const prefs = await getPreferences(user.id)
  const today = todayInTimeZone(prefs.timezone)
  await syncRecurrences(user.id, today)
  const period = parseReportPeriod(Object.fromEntries(request.nextUrl.searchParams), today)
  const report = await getReport(user.id, period, today)

  // Loaded on demand: the PDF renderer never weighs on other routes (spec 10).
  const { renderReportPdf } = await import("@/server/reports/pdf/render")
  const pdf = await renderReportPdf(report, {
    userName: user.name || user.email,
    generatedAt: generatedAt(prefs.timezone),
  })
  return new Response(new Uint8Array(pdf), {
    headers: downloadHeaders("application/pdf", attachment(reportPdfName(period))),
  })
}
