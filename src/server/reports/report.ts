import "server-only"

import { and, desc, eq, gt, gte, inArray, isNotNull, isNull, lte, sql } from "drizzle-orm"
import { cache } from "react"
import { fiftyThirtyTwenty } from "@/lib/money"
import { percentChange } from "@/lib/percent"
import {
  addMonths,
  daysBetween,
  type IsoDate,
  type IsoMonth,
  monthBounds,
  monthOf,
} from "@/lib/dates"
import {
  periodBounds,
  periodLabel,
  periodMonthCount,
  periodMonths,
  periodNoun,
  previousPeriod,
  type ReportPeriod,
} from "@/lib/report-period"
import { listGoals } from "@/server/data/goals"
import { getPreferences } from "@/server/data/preferences"
import { listRecurrences } from "@/server/data/recurrences"
import { db } from "@/server/db"
import {
  budget,
  category,
  creditCard,
  financialAccount,
  goalContribution,
  transaction,
} from "@/server/db/schema"
import { buildInsights, type InsightCategory } from "@/server/insights"

/*
 * Reports (spec 8). Sums happen in SQL (grouped by category, month or day, always scoped by
 * userId and using the (userId, reportDate) index); JavaScript only combines a few hundred
 * grouped rows. Amounts by reportDate (card purchases count in the invoice's due month), except
 * the spending pace and calendar, which follow the purchase date: they are about *when* you spend.
 */

type Kind = "expense" | "income"

const alive = (userId: string) => and(eq(transaction.userId, userId), isNull(transaction.deletedAt))

const toBig = (v: string | null | undefined) => BigInt(v ?? "0")

const share = (part: bigint, total: bigint) =>
  total > 0n ? Number((part * 10000n) / total) / 100 : 0

export { percentChange } from "@/lib/percent"

export type ReportCategory = {
  id: string
  name: string
  icon: string
  color: number
  parentId: string | null
  kind: Kind
  budgetGroup: "essentials" | "lifestyle" | "savings" | null
}

async function listReportCategories(userId: string) {
  return db
    .select({
      id: category.id,
      name: category.name,
      icon: category.icon,
      color: category.color,
      parentId: category.parentId,
      kind: category.kind,
      budgetGroup: category.budgetGroup,
    })
    .from(category)
    .where(eq(category.userId, userId))
}

async function byCategory(userId: string, from: IsoDate, to: IsoDate) {
  const rows = await db
    .select({
      categoryId: transaction.categoryId,
      type: transaction.type,
      total: sql<string>`SUM(${transaction.amountCents})`,
    })
    .from(transaction)
    .where(
      and(
        alive(userId),
        inArray(transaction.type, ["expense", "income"]),
        gte(transaction.reportDate, from),
        lte(transaction.reportDate, to),
      ),
    )
    .groupBy(transaction.categoryId, transaction.type)
  return rows.map((r) => ({
    categoryId: r.categoryId,
    type: r.type as Kind,
    total: toBig(r.total),
  }))
}

async function byCategoryMonth(userId: string, fromMonth: IsoMonth, toMonth: IsoMonth) {
  const month = sql<string>`to_char(${transaction.reportDate}, 'YYYY-MM')`
  const rows = await db
    .select({
      categoryId: transaction.categoryId,
      type: transaction.type,
      month,
      total: sql<string>`SUM(${transaction.amountCents})`,
    })
    .from(transaction)
    .where(
      and(
        alive(userId),
        inArray(transaction.type, ["expense", "income"]),
        gte(transaction.reportDate, monthBounds(fromMonth).start),
        lte(transaction.reportDate, monthBounds(toMonth).end),
      ),
    )
    .groupBy(transaction.categoryId, transaction.type, month)
  return rows.map((r) => ({
    categoryId: r.categoryId,
    type: r.type as Kind,
    month: r.month,
    total: toBig(r.total),
  }))
}

/** Expenses per purchase date (pace and calendar). */
async function expensesByDay(userId: string, from: IsoDate, to: IsoDate) {
  const rows = await db
    .select({ date: transaction.date, total: sql<string>`SUM(${transaction.amountCents})` })
    .from(transaction)
    .where(
      and(
        alive(userId),
        eq(transaction.type, "expense"),
        gte(transaction.date, from),
        lte(transaction.date, to),
      ),
    )
    .groupBy(transaction.date)
  return new Map(rows.map((r) => [r.date, toBig(r.total)]))
}

async function topExpenses(userId: string, from: IsoDate, to: IsoDate) {
  return db
    .select({
      id: transaction.id,
      date: transaction.date,
      description: transaction.description,
      amountCents: transaction.amountCents,
      installmentNumber: transaction.installmentNumber,
      installmentTotal: transaction.installmentTotal,
      categoryId: transaction.categoryId,
      categoryName: category.name,
      categoryIcon: category.icon,
      categoryColor: category.color,
      accountName: financialAccount.name,
      cardName: creditCard.name,
    })
    .from(transaction)
    .leftJoin(
      category,
      and(eq(category.userId, transaction.userId), eq(category.id, transaction.categoryId)),
    )
    .leftJoin(
      financialAccount,
      and(
        eq(financialAccount.userId, transaction.userId),
        eq(financialAccount.id, transaction.accountId),
      ),
    )
    .leftJoin(
      creditCard,
      and(eq(creditCard.userId, transaction.userId), eq(creditCard.id, transaction.creditCardId)),
    )
    .where(
      and(
        alive(userId),
        eq(transaction.type, "expense"),
        gte(transaction.reportDate, from),
        lte(transaction.reportDate, to),
      ),
    )
    .orderBy(desc(transaction.amountCents), desc(transaction.date))
    .limit(10)
}

async function fixedVersusVariable(userId: string, from: IsoDate, to: IsoDate) {
  const [row] = await db
    .select({
      recurring: sql<string>`COALESCE(SUM(${transaction.amountCents}) FILTER (WHERE ${transaction.recurringRuleId} IS NOT NULL), 0)`,
      installments: sql<string>`COALESCE(SUM(${transaction.amountCents}) FILTER (WHERE ${transaction.installmentGroupId} IS NOT NULL AND ${transaction.recurringRuleId} IS NULL), 0)`,
      total: sql<string>`COALESCE(SUM(${transaction.amountCents}), 0)`,
    })
    .from(transaction)
    .where(
      and(
        alive(userId),
        eq(transaction.type, "expense"),
        gte(transaction.reportDate, from),
        lte(transaction.reportDate, to),
      ),
    )
  const recurring = toBig(row?.recurring)
  const installments = toBig(row?.installments)
  return { recurring, installments, oneOff: toBig(row?.total) - recurring - installments }
}

async function cardsBilled(userId: string, from: IsoDate, to: IsoDate) {
  const rows = await db
    .select({
      cardId: creditCard.id,
      name: creditCard.name,
      color: creditCard.color,
      total: sql<string>`COALESCE(SUM(${transaction.amountCents}), 0)`,
    })
    .from(creditCard)
    .leftJoin(
      transaction,
      and(
        eq(transaction.userId, creditCard.userId),
        eq(transaction.creditCardId, creditCard.id),
        isNull(transaction.deletedAt),
        eq(transaction.type, "expense"),
        gte(transaction.reportDate, from),
        lte(transaction.reportDate, to),
      ),
    )
    .where(eq(creditCard.userId, userId))
    .groupBy(creditCard.id)
    .orderBy(creditCard.name)
  return rows.map((r) => ({
    cardId: r.cardId,
    name: r.name,
    color: r.color,
    totalCents: toBig(r.total),
  }))
}

/** Installments already booked in the next `months` months after the current one. */
export async function committedInstallments(userId: string, today: IsoDate, months = 6) {
  const current = monthOf(today)
  const month = sql<string>`to_char(${transaction.reportDate}, 'YYYY-MM')`
  const rows = await db
    .select({
      month,
      cardId: transaction.creditCardId,
      total: sql<string>`SUM(${transaction.amountCents})`,
    })
    .from(transaction)
    .where(
      and(
        alive(userId),
        eq(transaction.type, "expense"),
        isNotNull(transaction.installmentGroupId),
        gt(transaction.reportDate, monthBounds(current).end),
        lte(transaction.reportDate, monthBounds(addMonths(current, months)).end),
      ),
    )
    .groupBy(month, transaction.creditCardId)
  return Array.from({ length: months }, (_, i) => {
    const m = addMonths(current, i + 1)
    const own = rows.filter((r) => r.month === m)
    const byCard: Record<string, bigint> = {}
    for (const r of own) byCard[r.cardId ?? "account"] = toBig(r.total)
    return { month: m, byCard, totalCents: own.reduce((a, r) => a + toBig(r.total), 0n) }
  })
}

async function budgetsFor(userId: string, months: IsoMonth[]) {
  const rows = await db
    .select({ categoryId: budget.categoryId, total: sql<string>`SUM(${budget.amountCents})` })
    .from(budget)
    .where(and(eq(budget.userId, userId), inArray(budget.month, months)))
    .groupBy(budget.categoryId)
  return new Map(rows.map((r) => [r.categoryId, toBig(r.total)]))
}

async function contributionsIn(userId: string, from: IsoDate, to: IsoDate) {
  const rows = await db
    .select({
      goalId: goalContribution.goalId,
      total: sql<string>`SUM(${goalContribution.amountCents})`,
    })
    .from(goalContribution)
    .where(
      and(
        eq(goalContribution.userId, userId),
        gte(goalContribution.date, from),
        lte(goalContribution.date, to),
      ),
    )
    .groupBy(goalContribution.goalId)
  return new Map(rows.map((r) => [r.goalId, toBig(r.total)]))
}

/** Sums leaf rows into their top-level category. */
function rollUp(
  rows: { categoryId: string | null; total: bigint }[],
  categories: Map<string, ReportCategory>,
) {
  const leaf = new Map<string, bigint>()
  const root = new Map<string, bigint>()
  for (const r of rows) {
    if (!r.categoryId) continue
    leaf.set(r.categoryId, (leaf.get(r.categoryId) ?? 0n) + r.total)
    const c = categories.get(r.categoryId)
    const rootId = c?.parentId ?? r.categoryId
    root.set(rootId, (root.get(rootId) ?? 0n) + r.total)
  }
  return { leaf, root }
}

export type ReportCategoryRow = {
  id: string
  name: string
  icon: string
  color: number
  totalCents: bigint
  share: number
  previousCents: bigint
  change: number | null
  /** Last 6 months up to the end of the period, oldest first. */
  sparkline: bigint[]
  children: Omit<ReportCategoryRow, "children" | "sparkline">[]
}

function buildMonthlySeries(rows: Awaited<ReturnType<typeof byCategoryMonth>>, months: IsoMonth[]) {
  return months.map((month) => {
    let income = 0n
    let expense = 0n
    for (const r of rows) {
      if (r.month !== month) continue
      if (r.type === "income") income += r.total
      else expense += r.total
    }
    return { month, income, expense, result: income - expense }
  })
}

function transactionsLink(period: ReportPeriod) {
  const { from, to } = periodBounds(period)
  return (filters: { categoryId?: string; type?: "despesa" | "receita" }) => {
    const p = new URLSearchParams()
    if (period.kind === "month") p.set("mes", period.month)
    else {
      p.set("de", from)
      p.set("ate", to)
    }
    if (filters.type) p.set("tipo", filters.type)
    if (filters.categoryId) p.set("categoria", filters.categoryId)
    return `/transacoes?${p.toString()}`
  }
}

/**
 * React's cache() compares arguments by identity, so a `{ kind, month }` built by each section
 * would never hit. The period travels as a string and the report is computed once per request.
 */
const cachedReport = cache((userId: string, periodKey: string, today: IsoDate) =>
  buildReport(userId, JSON.parse(periodKey) as ReportPeriod, today),
)

/** The whole report for a period (spec 8.2 and 8.3). Cached per request. */
export function getReport(userId: string, period: ReportPeriod, today: IsoDate) {
  return cachedReport(userId, JSON.stringify(period), today)
}

async function buildReport(userId: string, period: ReportPeriod, today: IsoDate) {
  const { from, to } = periodBounds(period)
  const prev = previousPeriod(period)
  const prevBounds = periodBounds(prev)
  const months = periodMonths(period)
  const startMonth = months[0]!
  const endMonth = months[months.length - 1]!
  const seriesFrom =
    addMonths(endMonth, -11) < addMonths(startMonth, -3)
      ? addMonths(endMonth, -11)
      : addMonths(startMonth, -3)
  const paceFrom = period.kind === "month" ? monthBounds(addMonths(period.month, -3)).start : from
  const dailyFrom = paceFrom < from ? paceFrom : from

  const [
    cats,
    current,
    previous,
    monthly,
    daily,
    top,
    fixed,
    billed,
    committed,
    budgets,
    contributions,
    goals,
    rules,
    prefs,
  ] = await Promise.all([
    listReportCategories(userId),
    byCategory(userId, from, to),
    byCategory(userId, prevBounds.from, prevBounds.to),
    byCategoryMonth(userId, seriesFrom, endMonth),
    expensesByDay(userId, dailyFrom, to),
    topExpenses(userId, from, to),
    fixedVersusVariable(userId, from, to),
    cardsBilled(userId, from, to),
    committedInstallments(userId, today),
    budgetsFor(userId, months),
    contributionsIn(userId, from, to),
    listGoals(userId, today),
    listRecurrences(userId, today),
    getPreferences(userId),
  ])
  const catMap = new Map(cats.map((c) => [c.id, c as ReportCategory]))
  const sum = (rows: { type: Kind; total: bigint }[], type: Kind) =>
    rows.filter((r) => r.type === type).reduce((a, r) => a + r.total, 0n)

  // 1. Summary.
  const income = sum(current, "income")
  const expense = sum(current, "expense")
  const prevIncome = sum(previous, "income")
  const prevExpense = sum(previous, "expense")
  const baselineMonths = [1, 2, 3].map((i) => addMonths(startMonth, -i))
  const baseline = buildMonthlySeries(monthly, baselineMonths)
  const avg = (pick: (m: (typeof baseline)[number]) => bigint) =>
    baseline.reduce((a, m) => a + pick(m), 0n) / 3n
  const summary = {
    income,
    expense,
    result: income - expense,
    savingsRate: income > 0n ? Number(((income - expense) * 1000n) / income) / 10 : null,
    previous: { income: prevIncome, expense: prevExpense, result: prevIncome - prevExpense },
    /** Monthly average of the 3 months before the period. */
    average3: {
      income: avg((m) => m.income),
      expense: avg((m) => m.expense),
      result: avg((m) => m.result),
    },
  }

  // 2. Expenses by category, with subcategories, variation and a 6-month sparkline.
  const expenseRows = current.filter((r) => r.type === "expense")
  const now = rollUp(expenseRows, catMap)
  const before = rollUp(
    previous.filter((r) => r.type === "expense"),
    catMap,
  )
  const sparkMonths = Array.from({ length: 6 }, (_, i) => addMonths(endMonth, i - 5))
  const sparkByMonth = new Map(
    sparkMonths.map((m) => [
      m,
      rollUp(
        monthly.filter((r) => r.type === "expense" && r.month === m),
        catMap,
      ).root,
    ]),
  )
  const describe = (id: string, total: bigint, previousCents: bigint) => {
    const c = catMap.get(id)
    return {
      id,
      name: c?.name ?? "Sem categoria",
      icon: c?.icon ?? "other",
      color: c?.color ?? 12,
      totalCents: total,
      share: share(total, expense),
      previousCents,
      change: percentChange(total, previousCents),
    }
  }
  const categories: ReportCategoryRow[] = [...now.root.entries()]
    .map(([id, total]) => ({
      ...describe(id, total, before.root.get(id) ?? 0n),
      sparkline: sparkMonths.map((m) => sparkByMonth.get(m)?.get(id) ?? 0n),
      children: [...now.leaf.entries()]
        .filter(([leafId]) => catMap.get(leafId)?.parentId === id)
        .map(([leafId, leafTotal]) => describe(leafId, leafTotal, before.leaf.get(leafId) ?? 0n))
        .sort((a, b) => (b.totalCents > a.totalCents ? 1 : -1)),
    }))
    .sort((a, b) => (b.totalCents > a.totalCents ? 1 : -1))

  // 3. Evolution: last 12 months up to the end of the period.
  const evolution = buildMonthlySeries(
    monthly,
    Array.from({ length: 12 }, (_, i) => addMonths(endMonth, i - 11)),
  )

  // 4. Spending pace (month periods): cumulative by day vs the average of the 3 months before.
  let pace: { day: number; current: bigint | null; average: bigint }[] | null = null
  if (period.kind === "month") {
    const cumulative = (month: IsoMonth) => {
      const { start, end } = monthBounds(month)
      const out: bigint[] = []
      let acc = 0n
      for (let d = start, i = 0; d <= end; i++) {
        acc += daily.get(d) ?? 0n
        out.push(acc)
        d = `${month}-${String(i + 2).padStart(2, "0")}`
      }
      return out
    }
    const days = Number(to.slice(8, 10))
    const mine = cumulative(period.month)
    const past = baselineMonths.map(cumulative)
    pace = Array.from({ length: days }, (_, i) => {
      const date = `${period.month}-${String(i + 1).padStart(2, "0")}`
      const average =
        past.reduce((a, series) => a + (series[Math.min(i, series.length - 1)] ?? 0n), 0n) / 3n
      return { day: i + 1, current: date <= today ? mine[i]! : null, average }
    })
  }

  // 5. Calendar by purchase date, and the weekday with most spending.
  const calendar: { date: IsoDate; totalCents: bigint }[] = []
  const weekdayTotals = Array.from({ length: 7 }, () => 0n)
  const lastDay = to < today ? to : today
  for (let i = 0; i <= daysBetween(from, to); i++) {
    const date = new Date(Date.parse(`${from}T00:00:00Z`) + i * 86_400_000)
      .toISOString()
      .slice(0, 10)
    const total = daily.get(date) ?? 0n
    calendar.push({ date, totalCents: total })
    if (date <= lastDay) {
      const weekday = new Date(`${date}T00:00:00Z`).getUTCDay()
      weekdayTotals[weekday] = weekdayTotals[weekday]! + total
    }
  }
  const daysCovered = lastDay >= from ? daysBetween(from, lastDay) + 1 : 0

  // 7. Budget × actual (budgets of the months in the period).
  const budgetRows = [...budgets.entries()]
    .map(([categoryId, budgetCents]) => ({
      ...describe(categoryId, now.root.get(categoryId) ?? 0n, 0n),
      budgetCents,
      spentCents: now.root.get(categoryId) ?? 0n,
    }))
    .sort((a, b) => (b.budgetCents > a.budgetCents ? 1 : -1))

  // 9. 50/30/20: real split (by the categories' groups) against the reference.
  const groupOf = (id: string) => {
    const c = catMap.get(id)
    return (
      c?.budgetGroup ?? (c?.parentId ? catMap.get(c.parentId)?.budgetGroup : null) ?? "lifestyle"
    )
  }
  const groups = { essentials: 0n, lifestyle: 0n, savings: 0n }
  for (const [id, total] of now.leaf) groups[groupOf(id)] += total
  const result = income - expense
  const realSavings = groups.savings + (result > 0n ? result : 0n)

  // 12. Income by source.
  const incomeRoots = rollUp(
    current.filter((r) => r.type === "income"),
    catMap,
  ).root
  const incomeSources = [...incomeRoots.entries()]
    .map(([id, total]) => ({ ...describe(id, total, 0n), share: share(total, income) }))
    .sort((a, b) => (b.totalCents > a.totalCents ? 1 : -1))

  // 11. Goals: progress and what moved in the period.
  const goalRows = goals
    .filter((g) => g.status !== "archived")
    .map((g) => ({
      id: g.id,
      name: g.name,
      icon: g.icon,
      color: g.color,
      savedCents: g.savedCents,
      targetCents: g.targetCents,
      status: g.status,
      periodCents: contributions.get(g.id) ?? 0n,
    }))

  // Insights (8.3).
  const baselineByCat = rollUp(
    monthly.filter((r) => r.type === "expense" && baselineMonths.includes(r.month)),
    catMap,
  )
  const insightCategories: InsightCategory[] = []
  for (const [id, total] of [...now.leaf, ...now.root]) {
    const c = catMap.get(id)
    if (!c || insightCategories.some((x) => x.id === id)) continue
    const base =
      (c.parentId === null ? baselineByCat.root.get(id) : baselineByCat.leaf.get(id)) ?? 0n
    insightCategories.push({
      id,
      name: c.name,
      parentId: c.parentId,
      budgetGroup: groupOf(id),
      totalCents: c.parentId === null ? (now.root.get(id) ?? total) : total,
      baselineMonthlyCents: base / 3n,
    })
  }
  const subscriptionsMonthlyCents = rules.rules
    .filter((r) => {
      if (r.state !== "active" || r.type !== "expense" || !r.categoryId) return false
      const c = catMap.get(r.categoryId)
      const root = c?.parentId ? catMap.get(c.parentId) : c
      return /assinatura/i.test(root?.name ?? "")
    })
    .reduce((a, r) => a + r.monthlyCents, 0n)
  const monthCount = periodMonthCount(period)
  const insights = buildInsights({
    noun: periodNoun(period),
    isMonth: period.kind === "month",
    months: monthCount,
    incomeCents: income,
    expenseCents: expense,
    previous: { incomeCents: prevIncome, expenseCents: prevExpense },
    categories: insightCategories,
    subscriptionsMonthlyCents,
    monthlyIncomeCents: prefs.monthlyIncomeCents ?? BigInt(Math.round(Number(income) / monthCount)),
    committedNextMonthCents: committed[0]?.totalCents ?? 0n,
    weekdayTotals,
    daysCovered,
    overBudget:
      period.kind === "month"
        ? budgetRows.map((b) => ({
            categoryId: b.id,
            name: b.name,
            budgetCents: b.budgetCents,
            spentCents: b.spentCents,
          }))
        : [],
    link: transactionsLink(period),
  })

  return {
    period,
    label: periodLabel(period),
    from,
    to,
    previousLabel: periodLabel(prev),
    summary,
    categories,
    evolution,
    pace,
    calendar,
    weekdayTotals,
    topExpenses: top,
    budgets: budgetRows,
    fixedVariable: fixed,
    fiftyThirtyTwenty: {
      incomeCents: income,
      real: { essentials: groups.essentials, lifestyle: groups.lifestyle, savings: realSavings },
      reference: fiftyThirtyTwenty(income),
    },
    cards: { billed, committed },
    goals: goalRows,
    incomeSources,
    insights,
    hasData: income > 0n || expense > 0n,
  }
}

export type Report = Awaited<ReturnType<typeof getReport>>
