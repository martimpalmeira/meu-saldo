import { daysBetween, type IsoDate, type IsoMonth, monthBounds, monthOf } from "./dates"

/** Budget math (spec 6.5). Pure functions, shared by server and client. */

export type BudgetLevel = "ok" | "warning" | "over"

/** Thresholds of the in-app alerts: one notification per threshold, category and month. */
export const ALERT_THRESHOLDS = [80, 100] as const
export type AlertThreshold = (typeof ALERT_THRESHOLDS)[number]

/** Whole percent used (floor), e.g. 79.9% is 79 so the 80% alert is not early. */
export function percentUsed(spentCents: bigint, budgetCents: bigint): number {
  if (budgetCents <= 0n) return 0
  return Number((spentCents * 100n) / budgetCents)
}

/** Green below 80%, amber from 80% to 100%, red above 100% (spec 7.7). */
export function budgetLevel(spentCents: bigint, budgetCents: bigint): BudgetLevel {
  const percent = percentUsed(spentCents, budgetCents)
  if (spentCents > budgetCents) return "over"
  return percent >= 80 ? "warning" : "ok"
}

/** Highest alert threshold reached, or null. */
export function reachedThreshold(spentCents: bigint, budgetCents: bigint): AlertThreshold | null {
  if (budgetCents <= 0n) return null
  if (spentCents >= budgetCents) return 100
  return percentUsed(spentCents, budgetCents) >= 80 ? 80 : null
}

/**
 * Days left in the month counting today; the whole month for a future month and 0 for a past
 * one.
 */
export function daysLeft(month: IsoMonth, today: IsoDate): number {
  const { start, end } = monthBounds(month)
  if (monthOf(today) > month) return 0
  const from = monthOf(today) === month ? today : start
  return daysBetween(from, end) + 1
}

/**
 * "Pode gastar R$ X por dia": (budget − spent) ÷ days left, rounded down to the cent. Null when
 * nothing is left or the month is over.
 */
export function dailyAllowance(
  budgetCents: bigint,
  spentCents: bigint,
  month: IsoMonth,
  today: IsoDate,
): bigint | null {
  const days = daysLeft(month, today)
  const left = budgetCents - spentCents
  if (days === 0 || left <= 0n) return null
  return left / BigInt(days)
}

/**
 * Suggested budget from the last months' spending: the average, rounded up to the next R$ 10
 * (a round number with a little room). Null when nothing was spent.
 */
export function suggestBudget(monthlySpent: bigint[]): bigint | null {
  if (monthlySpent.length === 0) return null
  const total = monthlySpent.reduce((a, b) => a + b, 0n)
  if (total <= 0n) return null
  const average = (total + BigInt(monthlySpent.length) - 1n) / BigInt(monthlySpent.length)
  const step = 1000n
  return ((average + step - 1n) / step) * step
}

/** 50/30/20 reference for a monthly income (spec 7.2 step 5 and report 9). */
export function fiftyThirtyTwenty(incomeCents: bigint) {
  const essentials = (incomeCents * 50n) / 100n
  const lifestyle = (incomeCents * 30n) / 100n
  return { essentials, lifestyle, savings: incomeCents - essentials - lifestyle }
}
