import "server-only"

import { renderToBuffer } from "@react-pdf/renderer"
import { createElement } from "react"
import type { Report } from "@/server/reports/report"
import { ReportDocument, type ReportPdfMeta } from "./report-document"
import { registerFonts } from "./theme"

/** Renders the report PDF. Imported on demand by the Route Handler (spec 8.4 / 10). */
export async function renderReportPdf(report: Report, meta: ReportPdfMeta): Promise<Buffer> {
  registerFonts()
  // `renderToBuffer` expects a <Document> element; the component returns one.
  const element = createElement(ReportDocument, { report, meta }) as Parameters<
    typeof renderToBuffer
  >[0]
  return renderToBuffer(element)
}
