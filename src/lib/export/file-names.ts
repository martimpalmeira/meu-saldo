import type { IsoDate } from "@/lib/dates"
import type { ReportPeriod } from "@/lib/report-period"

/** Part of an export file name that identifies the period: 2026-12, 2026-T4, 2026, 2026-03-05-a-2026-04-20. */
export function periodFileStem(period: ReportPeriod): string {
  switch (period.kind) {
    case "month":
      return period.month
    case "quarter":
      return `${period.year}-T${period.quarter}`
    case "year":
      return String(period.year)
    case "custom":
      return `${period.from}-a-${period.to}`
  }
}

export const reportPdfName = (period: ReportPeriod) =>
  `meu-saldo-relatorio-${periodFileStem(period)}.pdf`

export const transactionsCsvName = (period: ReportPeriod) =>
  `meu-saldo-transacoes-${periodFileStem(period)}.csv`

export const userDataZipName = (today: IsoDate) => `meu-saldo-meus-dados-${today}.zip`

/** Content-Disposition for a download; names here are ASCII, so no RFC 5987 encoding is needed. */
export function attachment(fileName: string) {
  return `attachment; filename="${fileName}"`
}
