import { and, eq, isNull } from "drizzle-orm"
import { beforeAll, describe, expect, it } from "vitest"
import {
  addDays,
  addMonths,
  type IsoDate,
  monthBounds,
  monthOf,
  todayInTimeZone,
} from "@/lib/dates"
import { periodBounds, type ReportPeriod } from "@/lib/report-period"
import { db } from "@/server/db"
import { category, transaction } from "@/server/db/schema"
import { getReport } from "@/server/reports/report"
import { seedDemoUser } from "@/server/services/demo-user"
import { createVerifiedUser } from "./helpers"

/*
 * Acceptance (Fase 7): reports are right with the demo user. Every figure is checked against an
 * independent computation in JavaScript over the raw rows.
 */

const today = todayInTimeZone("America/Sao_Paulo")
const month = monthOf(today)
let userId = ""
let rows: (typeof transaction.$inferSelect)[] = []
let parentOf = new Map<string, string | null>()
let groupOf = new Map<string, string | null>()

beforeAll(async () => {
  const seeded = await seedDemoUser({
    today,
    email: `demo.${Date.now()}@exemplo.com.br`,
    password: "senha do demo de teste",
  })
  userId = seeded.userId
  rows = await db
    .select()
    .from(transaction)
    .where(and(eq(transaction.userId, userId), isNull(transaction.deletedAt)))
  const cats = await db.select().from(category).where(eq(category.userId, userId))
  parentOf = new Map(cats.map((c) => [c.id, c.parentId]))
  groupOf = new Map(cats.map((c) => [c.id, c.budgetGroup]))
}, 120_000)

const sum = (list: { amountCents: bigint }[]) => list.reduce((a, r) => a + r.amountCents, 0n)
const inRange = (from: IsoDate, to: IsoDate, field: "reportDate" | "date" = "reportDate") =>
  rows.filter((r) => r[field] >= from && r[field] <= to)
const expenses = (from: IsoDate, to: IsoDate) =>
  inRange(from, to).filter((r) => r.type === "expense")
const incomes = (from: IsoDate, to: IsoDate) => inRange(from, to).filter((r) => r.type === "income")

describe("reports with the demo user (spec 8)", () => {
  it("has 12 months of data with cards, installments, recurrences and transfers", () => {
    const months = new Set(rows.map((r) => monthOf(r.date)))
    expect(months.size).toBeGreaterThanOrEqual(12)
    expect(rows.some((r) => r.creditCardId && r.installmentTotal && r.installmentTotal > 1)).toBe(
      true,
    )
    expect(rows.some((r) => r.recurringRuleId)).toBe(true)
    expect(rows.some((r) => r.type === "transfer")).toBe(true)
  })

  const periods: [string, ReportPeriod][] = [
    ["current month", { kind: "month", month }],
    ["previous month", { kind: "month", month: addMonths(month, -1) }],
    ["quarter", { kind: "quarter", year: Number(month.slice(0, 4)), quarter: 4 }],
    ["year", { kind: "year", year: Number(month.slice(0, 4)) }],
    ["custom", { kind: "custom", from: monthBounds(addMonths(month, -5)).start, to: today }],
  ]

  it.each(periods)("summary, categories, sources and splits add up (%s)", async (_, period) => {
    const report = await getReport(userId, period, today)
    const { from, to } = periodBounds(period)
    const exp = expenses(from, to)
    const inc = incomes(from, to)
    // Transfers (savings, invoice payments) never count.
    expect(report.summary.expense).toBe(sum(exp))
    expect(report.summary.income).toBe(sum(inc))
    expect(report.summary.result).toBe(sum(inc) - sum(exp))

    // Categories roll subcategories up into their parent.
    const byRoot = new Map<string, bigint>()
    for (const r of exp) {
      const root = parentOf.get(r.categoryId!) ?? r.categoryId!
      byRoot.set(root, (byRoot.get(root) ?? 0n) + r.amountCents)
    }
    expect(report.categories.length).toBe(byRoot.size)
    for (const c of report.categories) {
      expect(c.totalCents).toBe(byRoot.get(c.id))
      const direct = sum(exp.filter((r) => r.categoryId === c.id))
      expect(sum(c.children.map((x) => ({ amountCents: x.totalCents }))) + direct).toBe(
        c.totalCents,
      )
    }
    const shares = report.categories.reduce((a, c) => a + c.share, 0)
    if (report.summary.expense > 0n) expect(shares).toBeCloseTo(100, 0)
    expect(report.categories.map((c) => c.totalCents)).toEqual(
      [...report.categories.map((c) => c.totalCents)].sort((a, b) => (b > a ? 1 : b < a ? -1 : 0)),
    )

    expect(sum(report.incomeSources.map((s) => ({ amountCents: s.totalCents })))).toBe(sum(inc))

    const fv = report.fixedVariable
    expect(fv.recurring + fv.installments + fv.oneOff).toBe(sum(exp))
    expect(fv.recurring).toBe(sum(exp.filter((r) => r.recurringRuleId)))

    const g = report.fiftyThirtyTwenty.real
    const savingsGroup = sum(
      exp.filter(
        (r) =>
          (groupOf.get(r.categoryId!) ?? groupOf.get(parentOf.get(r.categoryId!) ?? "")) ===
          "savings",
      ),
    )
    const result = sum(inc) - sum(exp)
    expect(g.essentials + g.lifestyle + g.savings).toBe(sum(exp) + (result > 0n ? result : 0n))
    expect(g.savings).toBe(savingsGroup + (result > 0n ? result : 0n))

    // Cards: billed in the period by due date.
    for (const card of report.cards.billed) {
      expect(card.totalCents).toBe(sum(exp.filter((r) => r.creditCardId === card.cardId)))
    }

    // Top 10 expenses, biggest first, all in the period.
    expect(report.topExpenses.length).toBe(Math.min(10, exp.length))
    const biggest = [...exp].sort((a, b) => (b.amountCents > a.amountCents ? 1 : -1))[0]
    if (biggest) expect(report.topExpenses[0]!.amountCents).toBe(biggest.amountCents)

    // Calendar follows the purchase date.
    const calendarTotal = report.calendar.reduce((a, d) => a + d.totalCents, 0n)
    expect(calendarTotal).toBe(sum(inRange(from, to, "date").filter((r) => r.type === "expense")))

    expect(report.insights.length).toBeLessThanOrEqual(6)
    for (const i of report.insights) expect(["positive", "attention", "tip"]).toContain(i.kind)
  })

  it("compares with the previous period and the 3-month average", async () => {
    const report = await getReport(userId, { kind: "month", month }, today)
    const prev = monthBounds(addMonths(month, -1))
    expect(report.summary.previous.expense).toBe(sum(expenses(prev.start, prev.end)))
    expect(report.summary.previous.income).toBe(sum(incomes(prev.start, prev.end)))
    const avg =
      [1, 2, 3]
        .map((i) => monthBounds(addMonths(month, -i)))
        .reduce((a, b) => a + sum(expenses(b.start, b.end)), 0n) / 3n
    expect(report.summary.average3.expense).toBe(avg)
    // The demo user has enough history for 3 to 6 insights.
    expect(report.insights.length).toBeGreaterThanOrEqual(3)
  })

  it("evolution covers 12 months and the pace ends at today's cumulative", async () => {
    const report = await getReport(userId, { kind: "month", month }, today)
    expect(report.evolution.map((e) => e.month)).toEqual(
      Array.from({ length: 12 }, (_, i) => addMonths(month, i - 11)),
    )
    for (const e of report.evolution) {
      const b = monthBounds(e.month)
      expect(e.expense).toBe(sum(expenses(b.start, b.end)))
      expect(e.income).toBe(sum(incomes(b.start, b.end)))
    }
    const day = Number(today.slice(8, 10))
    const spentSoFar = sum(
      inRange(monthBounds(month).start, today, "date").filter((r) => r.type === "expense"),
    )
    expect(report.pace![day - 1]!.current).toBe(spentSoFar)
    expect(report.pace!.at(-1)!.current ?? null).toBe(
      day === report.pace!.length ? spentSoFar : null,
    )
  })

  it("committed installments are the future installment rows, month by month", async () => {
    const report = await getReport(userId, { kind: "month", month }, today)
    for (const c of report.cards.committed) {
      const b = monthBounds(c.month)
      expect(c.totalCents).toBe(sum(expenses(b.start, b.end).filter((r) => r.installmentGroupId)))
    }
    expect(report.cards.committed[0]!.totalCents).toBeGreaterThan(0n)
  })

  it("budget × actual uses the root categories", async () => {
    const report = await getReport(userId, { kind: "month", month }, today)
    expect(report.budgets.length).toBe(7)
    const { start, end } = monthBounds(month)
    for (const b of report.budgets) {
      const spent = sum(
        expenses(start, end).filter((r) => (parentOf.get(r.categoryId!) ?? r.categoryId) === b.id),
      )
      expect(b.spentCents).toBe(spent)
    }
  })

  it("a period that has not started yet: no days covered, only what is already scheduled", async () => {
    const future: ReportPeriod = { kind: "month", month: addMonths(month, 2) }
    const report = await getReport(userId, future, today)
    // No day of it has passed: no "which weekday you spend most" tip from scheduled rows.
    expect(report.insights.map((i) => i.id)).not.toContain("weekday")
    // Installments and recurrences already exist for that month; nothing else does.
    for (const c of report.categories) expect(c.totalCents).toBeGreaterThan(0n)
    expect(report.topExpenses.every((t) => t.date > today)).toBe(true)
  })

  it("never shows another user's data", async () => {
    const other = await createVerifiedUser("Bruno")
    const report = await getReport(other.session.user.id, { kind: "month", month }, today)
    expect(report.hasData).toBe(false)
    expect(report.categories).toEqual([])
    expect(report.topExpenses).toEqual([])
    expect(report.goals).toEqual([])
    expect(report.cards.billed).toEqual([])
  })
})

describe("home screen (spec 7.3)", () => {
  it("upcoming bills: pending, recurring and invoices in the next 15 days, by date", async () => {
    const { getUpcomingBills } = await import("@/server/data/dashboard")
    const bills = await getUpcomingBills(userId, today, 15)
    expect(bills.length).toBeGreaterThan(0)
    expect(bills.length).toBeLessThanOrEqual(8)
    expect(bills.map((b) => b.date)).toEqual([...bills.map((b) => b.date)].sort())
    for (const b of bills) expect(b.date <= addDays(today, 15)).toBe(true)
    expect(bills.some((b) => b.description === "Dentista" && b.kind === "pending")).toBe(true)
    expect(bills.filter((b) => b.kind === "recurrence").every((b) => b.date > today)).toBe(true)
  })
})
