import {
  addDays,
  addMonths,
  daysBetween,
  formatMonthLabel,
  formatShortDate,
  isIsoDate,
  isIsoMonth,
  type IsoDate,
  type IsoMonth,
  monthBounds,
  monthOf,
} from "./dates"

/*
 * Report period (spec 8.1): month (default), quarter, year or a custom range, always compared
 * with the previous equivalent period. Lives in the URL; invalid values fall back to the
 * current month.
 */

export type ReportPeriod =
  | { kind: "month"; month: IsoMonth }
  | { kind: "quarter"; year: number; quarter: 1 | 2 | 3 | 4 }
  | { kind: "year"; year: number }
  | { kind: "custom"; from: IsoDate; to: IsoDate }

export type ReportParams = Record<string, string | string[] | undefined>

/** Longest custom range accepted (keeps the queries bounded). */
export const MAX_CUSTOM_DAYS = 366 * 3

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)

const quarterOf = (month: IsoMonth) =>
  (Math.floor((Number(month.slice(5, 7)) - 1) / 3) + 1) as 1 | 2 | 3 | 4

const validYear = (y: number) => Number.isInteger(y) && y >= 2000 && y <= 2100

export function parseReportPeriod(params: ReportParams, today: IsoDate): ReportPeriod {
  const current = monthOf(today)
  const kind = first(params.periodo)
  if (kind === "trimestre") {
    const match = /^(\d{4})-T([1-4])$/.exec(first(params.trimestre) ?? "")
    if (match && validYear(Number(match[1]))) {
      return { kind: "quarter", year: Number(match[1]), quarter: Number(match[2]) as 1 | 2 | 3 | 4 }
    }
    return { kind: "quarter", year: Number(current.slice(0, 4)), quarter: quarterOf(current) }
  }
  if (kind === "ano") {
    const year = Number(first(params.ano))
    return { kind: "year", year: validYear(year) ? year : Number(current.slice(0, 4)) }
  }
  if (kind === "personalizado") {
    const from = first(params.de) ?? ""
    const to = first(params.ate) ?? ""
    if (
      isIsoDate(from) &&
      isIsoDate(to) &&
      from <= to &&
      daysBetween(from, to) <= MAX_CUSTOM_DAYS
    ) {
      return { kind: "custom", from, to }
    }
    return { kind: "custom", from: monthBounds(current).start, to: today }
  }
  const month = first(params.mes) ?? ""
  return { kind: "month", month: isIsoMonth(month) ? month : current }
}

export function serializeReportPeriod(period: ReportPeriod): string {
  const p = new URLSearchParams()
  switch (period.kind) {
    case "month":
      p.set("mes", period.month)
      break
    case "quarter":
      p.set("periodo", "trimestre")
      p.set("trimestre", `${period.year}-T${period.quarter}`)
      break
    case "year":
      p.set("periodo", "ano")
      p.set("ano", String(period.year))
      break
    case "custom":
      p.set("periodo", "personalizado")
      p.set("de", period.from)
      p.set("ate", period.to)
  }
  return p.toString()
}

export function periodBounds(period: ReportPeriod): { from: IsoDate; to: IsoDate } {
  switch (period.kind) {
    case "month":
      return { from: monthBounds(period.month).start, to: monthBounds(period.month).end }
    case "quarter": {
      const startMonth = `${period.year}-${String((period.quarter - 1) * 3 + 1).padStart(2, "0")}`
      return { from: monthBounds(startMonth).start, to: monthBounds(addMonths(startMonth, 2)).end }
    }
    case "year":
      return { from: `${period.year}-01-01`, to: `${period.year}-12-31` }
    case "custom":
      return { from: period.from, to: period.to }
  }
}

/** Same kind of period, moved `delta` steps (custom ranges move by their own length). */
export function shiftPeriod(period: ReportPeriod, delta: number): ReportPeriod {
  switch (period.kind) {
    case "month":
      return { kind: "month", month: addMonths(period.month, delta) }
    case "quarter": {
      const index = period.year * 4 + (period.quarter - 1) + delta
      return {
        kind: "quarter",
        year: Math.floor(index / 4),
        quarter: ((index % 4) + 1) as 1 | 2 | 3 | 4,
      }
    }
    case "year":
      return { kind: "year", year: period.year + delta }
    case "custom": {
      const length = daysBetween(period.from, period.to) + 1
      return {
        kind: "custom",
        from: addDays(period.from, length * delta),
        to: addDays(period.to, length * delta),
      }
    }
  }
}

export const previousPeriod = (period: ReportPeriod) => shiftPeriod(period, -1)

/** Months the period touches, oldest first. */
export function periodMonths(period: ReportPeriod): IsoMonth[] {
  const { from, to } = periodBounds(period)
  const months: IsoMonth[] = []
  for (let m = monthOf(from); m <= monthOf(to); m = addMonths(m, 1)) months.push(m)
  return months
}

/** Length of the period in months (fractional for custom ranges), for monthly averages. */
export function periodMonthCount(period: ReportPeriod): number {
  if (period.kind !== "custom") return periodMonths(period).length
  return Math.max(1, (daysBetween(period.from, period.to) + 1) / 30.4375)
}

const upperFirst = (text: string) => text.charAt(0).toLocaleUpperCase("pt-BR") + text.slice(1)

export function periodLabel(period: ReportPeriod): string {
  switch (period.kind) {
    case "month":
      return upperFirst(formatMonthLabel(period.month))
    case "quarter":
      return `${period.quarter}º trimestre de ${period.year}`
    case "year":
      return String(period.year)
    case "custom":
      return `${formatShortDate(period.from)} a ${formatShortDate(period.to)}`
  }
}

/** "este mês", "este trimestre"... for sentences in insights. */
export function periodNoun(period: ReportPeriod): { this: string; previous: string } {
  switch (period.kind) {
    case "month":
      return { this: "este mês", previous: "do mês passado" }
    case "quarter":
      return { this: "neste trimestre", previous: "do trimestre anterior" }
    case "year":
      return { this: "neste ano", previous: "do ano anterior" }
    case "custom":
      return { this: "neste período", previous: "do período anterior" }
  }
}
