/**
 * Calendar dates without time ("YYYY-MM-DD") and months ("YYYY-MM"). Transactions store plain
 * dates, so math here runs in UTC on purpose: no daylight-saving or time-zone drift. Only
 * "today" depends on the user's time zone.
 */

export type IsoDate = string
export type IsoMonth = string

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/
const ISO_MONTH = /^(\d{4})-(\d{2})$/

function toUtc(date: IsoDate): Date {
  const m = ISO_DATE.exec(date)
  if (!m) throw new RangeError(`Invalid date: ${date}`)
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])))
}

function fromUtc(d: Date): IsoDate {
  return d.toISOString().slice(0, 10)
}

/** True for real calendar dates between 1900 and 2199 (rejects 2026-02-30). */
export function isIsoDate(value: string): boolean {
  const m = ISO_DATE.exec(value)
  if (!m) return false
  const year = Number(m[1])
  if (year < 1900 || year > 2199) return false
  return fromUtc(toUtc(value)) === value
}

export function isIsoMonth(value: string): boolean {
  const m = ISO_MONTH.exec(value)
  if (!m) return false
  const month = Number(m[2])
  const year = Number(m[1])
  return month >= 1 && month <= 12 && year >= 1900 && year <= 2199
}

/** Today's date as seen in the given IANA time zone. */
export function todayInTimeZone(timeZone: string, now: Date = new Date()): IsoDate {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now)
}

export function addDays(date: IsoDate, days: number): IsoDate {
  const d = toUtc(date)
  d.setUTCDate(d.getUTCDate() + days)
  return fromUtc(d)
}

export function monthOf(date: IsoDate): IsoMonth {
  return date.slice(0, 7)
}

export function addMonths(month: IsoMonth, months: number): IsoMonth {
  const m = ISO_MONTH.exec(month)
  if (!m) throw new RangeError(`Invalid month: ${month}`)
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1 + months, 1))
  return d.toISOString().slice(0, 7)
}

/** First and last day of a month (handles 28/29/30/31-day months). */
export function monthBounds(month: IsoMonth): { start: IsoDate; end: IsoDate } {
  const start = `${month}-01`
  const end = addDays(`${addMonths(month, 1)}-01`, -1)
  return { start, end }
}

const MONTH_LABEL = new Intl.DateTimeFormat("pt-BR", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
})
const WEEKDAY_LABEL = new Intl.DateTimeFormat("pt-BR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
})
const WEEKDAY_YEAR_LABEL = new Intl.DateTimeFormat("pt-BR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
})
const SHORT_LABEL = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "UTC",
})

/** "dezembro de 2026" */
export function formatMonthLabel(month: IsoMonth): string {
  return MONTH_LABEL.format(toUtc(`${month}-01`))
}

/** "Hoje", "Ontem", "Amanhã" or "sexta-feira, 11 de dezembro" (with the year if not current). */
export function formatDayLabel(date: IsoDate, today: IsoDate): string {
  if (date === today) return "Hoje"
  if (date === addDays(today, -1)) return "Ontem"
  if (date === addDays(today, 1)) return "Amanhã"
  const formatter = date.slice(0, 4) === today.slice(0, 4) ? WEEKDAY_LABEL : WEEKDAY_YEAR_LABEL
  const label = formatter.format(toUtc(date))
  return label.charAt(0).toUpperCase() + label.slice(1)
}

/** "11/12/2026" */
export function formatShortDate(date: IsoDate): string {
  return SHORT_LABEL.format(toUtc(date))
}

/** Whole days from `a` to `b` (negative when b is before a). */
export function daysBetween(a: IsoDate, b: IsoDate): number {
  return Math.round((toUtc(b).getTime() - toUtc(a).getTime()) / 86_400_000)
}

/** Whole months from month `a` to month `b`. */
export function monthsBetween(a: IsoMonth, b: IsoMonth): number {
  const [ay, am] = a.split("-").map(Number)
  const [by, bm] = b.split("-").map(Number)
  return (by! - ay!) * 12 + (bm! - am!)
}

/** The given day in the month, clamped to the month's last day (31 in February = 28/29). */
export function dayInMonth(month: IsoMonth, day: number): IsoDate {
  const last = Number(monthBounds(month).end.slice(8))
  return `${month}-${String(Math.min(day, last)).padStart(2, "0")}`
}

/** "sexta-feira" */
export function weekdayName(date: IsoDate): string {
  return new Intl.DateTimeFormat("pt-BR", { weekday: "long", timeZone: "UTC" }).format(toUtc(date))
}

/** "5 de março" */
export function dayMonthLabel(date: IsoDate): string {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(toUtc(date))
}
