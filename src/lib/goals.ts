import { type IsoDate, monthOf, monthsBetween } from "./dates"

/** Goal math (spec 6.6). Pure functions, shared by server and client. */

/** Progress in whole percent, capped at 100 for the ring (saved may go past the target). */
export function goalPercent(savedCents: bigint, targetCents: bigint): number {
  if (targetCents <= 0n || savedCents <= 0n) return 0
  const percent = Number((savedCents * 100n) / targetCents)
  return Math.min(100, percent)
}

/** Months left to save, counting the current one: Dec 13 → Jun 30 is 7 (Dec..Jun). */
export function monthsLeft(today: IsoDate, targetDate: IsoDate): number {
  if (targetDate < today) return 0
  return monthsBetween(monthOf(today), monthOf(targetDate)) + 1
}

export type MonthlyPlan =
  | { kind: "done" }
  | { kind: "no-date" }
  | { kind: "late" }
  | { kind: "monthly"; cents: bigint; months: number }

/**
 * "Para chegar lá, guarde R$ X por mês" = what is missing ÷ months left (rounded up to the
 * cent, so following it reaches the goal).
 */
export function monthlyPlan(
  savedCents: bigint,
  targetCents: bigint,
  targetDate: IsoDate | null,
  today: IsoDate,
): MonthlyPlan {
  const missing = targetCents - savedCents
  if (missing <= 0n) return { kind: "done" }
  if (!targetDate) return { kind: "no-date" }
  const months = monthsLeft(today, targetDate)
  if (months === 0) return { kind: "late" }
  return { kind: "monthly", cents: (missing + BigInt(months) - 1n) / BigInt(months), months }
}
