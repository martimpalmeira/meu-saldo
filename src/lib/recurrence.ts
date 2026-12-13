import {
  addDays,
  addMonths,
  dayInMonth,
  dayMonthLabel,
  daysBetween,
  type IsoDate,
  monthOf,
  monthsBetween,
  weekdayName,
} from "./dates"

/**
 * Recurring transactions calendar (spec 6.4). Pure functions, shared by server and client.
 *
 * Occurrence n is computed from the start date (never from the previous occurrence), so a rent
 * due on the 31st falls on 28/02 and goes back to 31/03: it never drifts.
 */

export const FREQUENCIES = ["weekly", "monthly", "yearly"] as const
export type Frequency = (typeof FREQUENCIES)[number]

export type Schedule = {
  frequency: Frequency
  /** Every `interval` weeks/months/years (1 = every one). */
  interval: number
  startDate: IsoDate
  /** Last day an occurrence may fall on (inclusive); null = no end. */
  endDate: IsoDate | null
}

/** Date of occurrence `n` (0 = the start date). */
export function occurrenceAt(schedule: Schedule, n: number): IsoDate {
  const { startDate, interval } = schedule
  const day = Number(startDate.slice(8))
  if (schedule.frequency === "weekly") return addDays(startDate, 7 * interval * n)
  const months = (schedule.frequency === "yearly" ? 12 : 1) * interval * n
  return dayInMonth(addMonths(monthOf(startDate), months), day)
}

/** Index of an occurrence on or just before `date` (a safe place to start searching). */
function indexNear(schedule: Schedule, date: IsoDate): number {
  if (date <= schedule.startDate) return 0
  const step =
    schedule.frequency === "weekly"
      ? Math.floor(daysBetween(schedule.startDate, date) / (7 * schedule.interval))
      : Math.floor(
          monthsBetween(monthOf(schedule.startDate), monthOf(date)) /
            ((schedule.frequency === "yearly" ? 12 : 1) * schedule.interval),
        )
  return Math.max(0, step - 1)
}

/** First occurrence on or after `date`, or null when the schedule has ended. */
export function nextOnOrAfter(schedule: Schedule, date: IsoDate): IsoDate | null {
  for (let n = indexNear(schedule, date); ; n++) {
    const d = occurrenceAt(schedule, n)
    if (schedule.endDate && d > schedule.endDate) return null
    if (d >= date) return d
  }
}

/** Occurrences in [from, to], in order. */
export function occurrencesBetween(schedule: Schedule, from: IsoDate, to: IsoDate): IsoDate[] {
  const dates: IsoDate[] = []
  for (let n = indexNear(schedule, from); ; n++) {
    const d = occurrenceAt(schedule, n)
    if (d > to || (schedule.endDate && d > schedule.endDate)) break
    if (d >= from) dates.push(d)
  }
  return dates
}

/** "Todo mês, dia 31", "A cada 2 semanas, às sextas-feiras", "Todo ano, em 5 de março". */
export function describeSchedule(schedule: Pick<Schedule, "frequency" | "interval" | "startDate">) {
  const { frequency, interval, startDate } = schedule
  if (frequency === "weekly") {
    const weekday = weekdayName(startDate)
    // "às segundas-feiras" (feminine) but "aos sábados" / "aos domingos" (masculine).
    const on = weekday.endsWith("feira")
      ? `às ${weekday.replace("-feira", "s-feiras")}`
      : `aos ${weekday}s`
    return interval === 1 ? `Toda semana, ${on}` : `A cada ${interval} semanas, ${on}`
  }
  if (frequency === "monthly") {
    const day = Number(startDate.slice(8))
    return interval === 1 ? `Todo mês, dia ${day}` : `A cada ${interval} meses, dia ${day}`
  }
  const label = dayMonthLabel(startDate)
  return interval === 1 ? `Todo ano, em ${label}` : `A cada ${interval} anos, em ${label}`
}

/**
 * Average value per month (for "gastos fixos por mês"): weekly × 52 / 12, monthly / interval,
 * yearly / 12. Rounded to the cent.
 */
export function monthlyEquivalent(amountCents: bigint, frequency: Frequency, interval: number) {
  const [num, den] =
    frequency === "weekly"
      ? [52n, 12n * BigInt(interval)]
      : frequency === "monthly"
        ? [1n, BigInt(interval)]
        : [1n, 12n * BigInt(interval)]
  return (amountCents * num * 2n + den) / (den * 2n)
}

/** Presets offered by the "Repetir" field. */
export const REPEAT_PRESETS = [
  { key: "weekly-1", label: "Toda semana", frequency: "weekly", interval: 1 },
  { key: "weekly-2", label: "A cada 2 semanas", frequency: "weekly", interval: 2 },
  { key: "monthly-1", label: "Todo mês", frequency: "monthly", interval: 1 },
  { key: "monthly-2", label: "A cada 2 meses", frequency: "monthly", interval: 2 },
  { key: "monthly-3", label: "A cada 3 meses", frequency: "monthly", interval: 3 },
  { key: "monthly-6", label: "A cada 6 meses", frequency: "monthly", interval: 6 },
  { key: "yearly-1", label: "Todo ano", frequency: "yearly", interval: 1 },
] as const satisfies readonly {
  key: string
  label: string
  frequency: Frequency
  interval: number
}[]
