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
import { periodBounds, previousPeriod, type ReportPeriod } from "@/lib/report-period"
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

    // Spending by account and card: every expense belongs to exactly one of them.
    const prevBounds = periodBounds(previousPeriod(period))
    const prevExp = expenses(prevBounds.from, prevBounds.to)
    const sourceOf = (r: (typeof rows)[number]) => r.creditCardId ?? r.accountId
    const { rows: sources, split } = report.sources
    expect(sources.reduce((a, x) => a + x.totalCents, 0n)).toBe(sum(exp))
    expect(split.cards).toBe(sum(exp.filter((r) => r.creditCardId)))
    expect(split.accounts).toBe(sum(exp.filter((r) => r.accountId)))
    for (const source of sources) {
      const own = exp.filter((r) => sourceOf(r) === source.id)
      expect(source.totalCents).toBe(sum(own))
      expect(source.count).toBe(own.length)
      expect(source.previousCents).toBe(sum(prevExp.filter((r) => sourceOf(r) === source.id)))
      expect(source.pendingCents).toBe(sum(own.filter((r) => r.status === "pending")))
      expect(source.installmentsCents).toBe(sum(own.filter((r) => r.installmentGroupId)))
      for (const c of source.categories) {
        expect(c.totalCents).toBe(
          sum(own.filter((r) => (parentOf.get(r.categoryId!) ?? r.categoryId) === c.id)),
        )
      }
      expect(source.categories.reduce((a, c) => a + c.totalCents, 0n)).toBe(source.totalCents)
      expect(source.topExpenses.map((t) => t.amountCents)).toEqual(
        own
          .map((r) => r.amountCents)
          .sort((a, b) => (b > a ? 1 : b < a ? -1 : 0))
          .slice(0, 3),
      )
      if (source.kind === "card") {
        expect(source.movement).toBeNull()
        continue
      }
      // The movement of an account matches its rows, whatever their kind.
      const all = inRange(from, to).filter((r) => r.accountId === source.id)
      const cardGroups = new Set(
        rows.filter((r) => r.type === "transfer" && r.creditCardId).map((r) => r.transferGroupId),
      )
      const m = source.movement!
      expect(m.income).toBe(sum(all.filter((r) => r.type === "income")))
      expect(m.invoicePayments).toBe(sum(all.filter((r) => cardGroups.has(r.transferGroupId))))
      expect(m.net).toBe(
        sum(all.filter((r) => r.direction === "in")) -
          sum(all.filter((r) => r.direction === "out")),
      )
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

  it("accounts and cards: 6-month trend, savings account without spending, invoice payments", async () => {
    const last = addMonths(month, -1)
    const report = await getReport(userId, { kind: "month", month: last }, today)
    const names = report.sources.rows.map((r) => r.name)
    expect(names).toEqual(expect.arrayContaining(["Roxinho", "Laranjinha", "Conta corrente"]))
    for (const source of report.sources.rows) {
      const expected = Array.from({ length: 6 }, (_, i) => {
        const b = monthBounds(addMonths(last, i - 5))
        return sum(
          expenses(b.start, b.end).filter((r) => (r.creditCardId ?? r.accountId) === source.id),
        )
      })
      expect(source.sparkline).toEqual(expected)
    }
    // Saving money is a transfer: it shows as movement, never as spending.
    const savings = report.sources.rows.find((r) => r.name === "Poupança")!
    expect(savings.totalCents).toBe(0n)
    expect(savings.movement).toMatchObject({ transfersIn: 50000n, invoicePayments: 0n })
    const checking = report.sources.rows.find((r) => r.name === "Conta corrente")!
    expect(checking.movement!.transfersOut).toBe(50000n)
    expect(checking.movement!.invoicePayments).toBeGreaterThan(0n)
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
    expect(report.sources.rows).toEqual([])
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
