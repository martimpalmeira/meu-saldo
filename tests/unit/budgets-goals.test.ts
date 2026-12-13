import { describe, expect, it } from "vitest"
import {
  budgetLevel,
  dailyAllowance,
  daysLeft,
  fiftyThirtyTwenty,
  percentUsed,
  reachedThreshold,
  suggestBudget,
} from "@/lib/budgets"
import { goalPercent, monthlyPlan, monthsLeft } from "@/lib/goals"

describe("budgets (spec 6.5)", () => {
  it("percent, level and alert thresholds", () => {
    expect(percentUsed(7999n, 10000n)).toBe(79)
    expect(reachedThreshold(7999n, 10000n)).toBeNull()
    expect(reachedThreshold(8000n, 10000n)).toBe(80)
    expect(reachedThreshold(9999n, 10000n)).toBe(80)
    expect(reachedThreshold(10000n, 10000n)).toBe(100)
    expect(reachedThreshold(25000n, 10000n)).toBe(100)
    expect(reachedThreshold(1n, 0n)).toBeNull()
    expect(budgetLevel(7900n, 10000n)).toBe("ok")
    expect(budgetLevel(8000n, 10000n)).toBe("warning")
    expect(budgetLevel(10000n, 10000n)).toBe("warning")
    expect(budgetLevel(10001n, 10000n)).toBe("over")
  })

  it("days left and the daily allowance", () => {
    expect(daysLeft("2026-12", "2026-12-13")).toBe(19) // 13..31
    expect(daysLeft("2027-02", "2026-12-13")).toBe(28)
    expect(daysLeft("2026-11", "2026-12-13")).toBe(0)
    expect(daysLeft("2026-12", "2026-12-31")).toBe(1)
    // (500 − 120) ÷ 19 days = 20,00
    expect(dailyAllowance(50000n, 12000n, "2026-12", "2026-12-13")).toBe(2000n)
    expect(dailyAllowance(50000n, 50000n, "2026-12", "2026-12-13")).toBeNull()
    expect(dailyAllowance(50000n, 0n, "2026-11", "2026-12-13")).toBeNull()
  })

  it("suggests the 3-month average rounded up to R$ 10", () => {
    expect(suggestBudget([45000n, 52000n, 48100n])).toBe(49000n) // avg 48.366,67 → 490,00
    expect(suggestBudget([30000n, 0n, 0n])).toBe(10000n)
    expect(suggestBudget([0n, 0n, 0n])).toBeNull()
    expect(suggestBudget([])).toBeNull()
  })

  it("50/30/20 split adds up to the income", () => {
    expect(fiftyThirtyTwenty(500001n)).toEqual({
      essentials: 250000n,
      lifestyle: 150000n,
      savings: 100001n,
    })
  })
})

describe("goals (spec 6.6)", () => {
  it("progress is capped for the ring", () => {
    expect(goalPercent(0n, 100000n)).toBe(0)
    expect(goalPercent(25000n, 100000n)).toBe(25)
    expect(goalPercent(150000n, 100000n)).toBe(100)
  })

  it("monthly amount to reach the target date", () => {
    expect(monthsLeft("2026-12-13", "2027-06-30")).toBe(7)
    expect(monthsLeft("2026-12-13", "2026-12-31")).toBe(1)
    expect(monthsLeft("2026-12-13", "2026-12-01")).toBe(0)
    expect(monthlyPlan(30000n, 100000n, "2027-06-30", "2026-12-13")).toEqual({
      kind: "monthly",
      cents: 10000n,
      months: 7,
    })
    // Rounded up: 1.000,00 ÷ 3 = 333,34
    expect(monthlyPlan(0n, 100000n, "2027-02-01", "2026-12-13")).toMatchObject({ cents: 33334n })
    expect(monthlyPlan(0n, 100000n, null, "2026-12-13")).toEqual({ kind: "no-date" })
    expect(monthlyPlan(0n, 100000n, "2026-01-01", "2026-12-13")).toEqual({ kind: "late" })
    expect(monthlyPlan(100000n, 100000n, "2026-01-01", "2026-12-13")).toEqual({ kind: "done" })
  })
})
