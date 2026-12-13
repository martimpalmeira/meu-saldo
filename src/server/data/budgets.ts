import "server-only"

import { and, eq, gte, inArray, isNull, like, lte, sql } from "drizzle-orm"
import {
  type AlertThreshold,
  dailyAllowance,
  percentUsed,
  reachedThreshold,
  suggestBudget,
} from "@/lib/budgets"
import {
  addMonths,
  daysBetween,
  formatMonthLabel,
  type IsoDate,
  type IsoMonth,
  monthBounds,
  monthOf,
} from "@/lib/dates"
import { formatCents } from "@/lib/money"
import { db } from "@/server/db"
import { budget, category, notification, transaction, userPreferences } from "@/server/db/schema"
import { NotFoundError, UserFacingError } from "@/server/errors"
import type { Executor } from "./invoice-core"
import { notify } from "./notifications"
import { userToday } from "./today"

/*
 * Monthly budgets per top-level expense category (spec 6.5). Spending is the month's expenses
 * by reportDate (card purchases count in the month of the invoice due date, like the reports),
 * with subcategories folded into their parent. Pending expenses count: they are planned money.
 */

/** Spending per top-level expense category, per month, for the months in [from, to]. */
async function spendingByRoot(ex: Executor, userId: string, from: IsoMonth, to: IsoMonth) {
  const root = sql<string>`COALESCE(${category.parentId}, ${category.id})`
  const month = sql<string>`to_char(${transaction.reportDate}, 'YYYY-MM')`
  const rows = await ex
    .select({
      month,
      root,
      spent: sql<string>`SUM(${transaction.amountCents})`,
    })
    .from(transaction)
    .innerJoin(
      category,
      and(eq(category.userId, transaction.userId), eq(category.id, transaction.categoryId)),
    )
    .where(
      and(
        eq(transaction.userId, userId),
        isNull(transaction.deletedAt),
        eq(transaction.type, "expense"),
        gte(transaction.reportDate, monthBounds(from).start),
        lte(transaction.reportDate, monthBounds(to).end),
      ),
    )
    .groupBy(month, root)
  const result = new Map<IsoMonth, Map<string, bigint>>()
  for (const r of rows) {
    const byRoot = result.get(r.month) ?? new Map<string, bigint>()
    byRoot.set(r.root, BigInt(r.spent))
    result.set(r.month, byRoot)
  }
  return result
}

async function budgetsOf(ex: Executor, userId: string, month: IsoMonth) {
  return ex
    .select({ categoryId: budget.categoryId, amountCents: budget.amountCents })
    .from(budget)
    .where(and(eq(budget.userId, userId), eq(budget.month, month)))
}

/** The budgets screen for a month (spec 7.7). */
export async function getBudgetMonth(userId: string, month: IsoMonth, today: IsoDate) {
  const [categories, budgets, spending, [prefs], previous] = await Promise.all([
    db
      .select({
        id: category.id,
        name: category.name,
        icon: category.icon,
        color: category.color,
        budgetGroup: category.budgetGroup,
        archivedAt: category.archivedAt,
      })
      .from(category)
      .where(
        and(eq(category.userId, userId), eq(category.kind, "expense"), isNull(category.parentId)),
      )
      .orderBy(category.sortOrder, category.name),
    budgetsOf(db, userId, month),
    spendingByRoot(db, userId, month, month),
    db
      .select({ income: userPreferences.monthlyIncomeCents })
      .from(userPreferences)
      .where(eq(userPreferences.userId, userId)),
    budgetsOf(db, userId, addMonths(month, -1)),
  ])
  const spent = spending.get(month) ?? new Map<string, bigint>()
  const budgetOf = new Map(budgets.map((b) => [b.categoryId, b.amountCents]))

  const items = categories
    .map((c) => {
      const budgetCents = budgetOf.get(c.id) ?? null
      const spentCents = spent.get(c.id) ?? 0n
      return {
        categoryId: c.id,
        name: c.name,
        icon: c.icon,
        color: c.color,
        budgetGroup: c.budgetGroup,
        archived: c.archivedAt !== null,
        budgetCents,
        spentCents,
        percent: budgetCents ? percentUsed(spentCents, budgetCents) : null,
      }
    })
    // Archived categories only show when they still have a budget or spending in the month.
    .filter((i) => !i.archived || i.budgetCents !== null || i.spentCents > 0n)

  const withBudget = items.filter((i) => i.budgetCents !== null)
  const budgetedCents = withBudget.reduce((a, i) => a + i.budgetCents!, 0n)
  const spentInBudgetsCents = withBudget.reduce((a, i) => a + i.spentCents, 0n)
  const byGroup = { essentials: 0n, lifestyle: 0n, savings: 0n }
  for (const i of withBudget) if (i.budgetGroup) byGroup[i.budgetGroup] += i.budgetCents!

  return {
    month,
    prevMonth: addMonths(month, -1),
    nextMonth: addMonths(month, 1),
    items,
    budgetedCents,
    spentInBudgetsCents,
    spentTotalCents: items.reduce((a, i) => a + i.spentCents, 0n),
    dailyAllowanceCents: dailyAllowance(budgetedCents, spentInBudgetsCents, month, today),
    previousCount: previous.length,
    incomeCents: prefs?.income ?? null,
    budgetedByGroup: byGroup,
  }
}

export type BudgetMonth = Awaited<ReturnType<typeof getBudgetMonth>>
export type BudgetItem = BudgetMonth["items"][number]

async function requireBudgetCategory(ex: Executor, userId: string, categoryId: string) {
  const [row] = await ex
    .select({ kind: category.kind, parentId: category.parentId, archivedAt: category.archivedAt })
    .from(category)
    .where(and(eq(category.userId, userId), eq(category.id, categoryId)))
  if (!row) throw new NotFoundError("Não encontramos essa categoria.")
  if (row.kind !== "expense") throw new UserFacingError("Orçamentos são só para despesas.")
  if (row.parentId) {
    throw new UserFacingError(
      "Orçamentos são por categoria principal; as subcategorias somam nela.",
    )
  }
  return row
}

/** Sets the month's budget of a category; zero removes it. */
export async function setBudget(
  userId: string,
  values: { categoryId: string; month: IsoMonth; amountCents: bigint },
) {
  await db.transaction(async (tx) => {
    await requireBudgetCategory(tx, userId, values.categoryId)
    const where = and(
      eq(budget.userId, userId),
      eq(budget.categoryId, values.categoryId),
      eq(budget.month, values.month),
    )
    if (values.amountCents === 0n) {
      await tx.delete(budget).where(where)
      return
    }
    await tx
      .insert(budget)
      .values({ userId, ...values })
      .onConflictDoUpdate({
        target: [budget.userId, budget.categoryId, budget.month],
        set: { amountCents: values.amountCents, updatedAt: new Date() },
      })
  })
}

/** Active top-level expense categories (budgets are only created for those). */
async function activeRoots(ex: Executor, userId: string) {
  const rows = await ex
    .select({ id: category.id })
    .from(category)
    .where(
      and(
        eq(category.userId, userId),
        eq(category.kind, "expense"),
        isNull(category.parentId),
        isNull(category.archivedAt),
      ),
    )
  return new Set(rows.map((r) => r.id))
}

/** "Copiar orçamentos do mês anterior": fills the categories without a budget this month. */
export async function copyPreviousBudgets(userId: string, month: IsoMonth) {
  return db.transaction(async (tx) => {
    const [previous, roots] = await Promise.all([
      budgetsOf(tx, userId, addMonths(month, -1)),
      activeRoots(tx, userId),
    ])
    const values = previous
      .filter((b) => roots.has(b.categoryId))
      .map((b) => ({ userId, categoryId: b.categoryId, month, amountCents: b.amountCents }))
    if (values.length === 0) {
      throw new UserFacingError("O mês anterior não tem orçamentos para copiar.")
    }
    const inserted = await tx
      .insert(budget)
      .values(values)
      .onConflictDoNothing({ target: [budget.userId, budget.categoryId, budget.month] })
      .returning({ id: budget.id })
    return inserted.length
  })
}

/**
 * "Sugerir com base na média dos últimos 3 meses": for categories without a budget this month,
 * the average of the 3 previous months (rounded up to R$ 10). Never overwrites a budget.
 */
export async function suggestBudgets(userId: string, month: IsoMonth) {
  return db.transaction(async (tx) => {
    const months = [-3, -2, -1].map((d) => addMonths(month, d))
    const [spending, roots] = await Promise.all([
      spendingByRoot(tx, userId, months[0]!, months[2]!),
      activeRoots(tx, userId),
    ])
    const values = [...roots].flatMap((categoryId) => {
      const amount = suggestBudget(months.map((m) => spending.get(m)?.get(categoryId) ?? 0n))
      return amount ? [{ userId, categoryId, month, amountCents: amount }] : []
    })
    if (values.length === 0) {
      throw new UserFacingError(
        "Ainda não há gastos nos últimos 3 meses para sugerir. Defina os valores à mão.",
      )
    }
    const inserted = await tx
      .insert(budget)
      .values(values)
      .onConflictDoNothing({ target: [budget.userId, budget.categoryId, budget.month] })
      .returning({ id: budget.id })
    return inserted.length
  })
}

/**
 * Moves budgets from categories that are going away (merge, delete with "move to", becoming a
 * subcategory) to `toId`'s top-level category, adding amounts when it already has one.
 */
export async function moveBudgets(ex: Executor, userId: string, fromIds: string[], toId: string) {
  if (fromIds.length === 0) return
  const [target] = await ex
    .select({ id: category.id, parentId: category.parentId })
    .from(category)
    .where(and(eq(category.userId, userId), eq(category.id, toId)))
  if (!target) return
  const rootId = target.parentId ?? target.id
  const moving = await ex
    .select()
    .from(budget)
    .where(and(eq(budget.userId, userId), inArray(budget.categoryId, fromIds)))
  await ex.delete(budget).where(and(eq(budget.userId, userId), inArray(budget.categoryId, fromIds)))
  for (const b of moving) {
    if (b.categoryId === rootId) continue
    await ex
      .insert(budget)
      .values({ userId, categoryId: rootId, month: b.month, amountCents: b.amountCents })
      .onConflictDoUpdate({
        target: [budget.userId, budget.categoryId, budget.month],
        set: { amountCents: sql`${budget.amountCents} + ${b.amountCents}`, updatedAt: new Date() },
      })
  }
}

/* ------------------------------------------------------------------ alerts */

function alertText(
  threshold: AlertThreshold,
  name: string,
  month: IsoMonth,
  today: IsoDate,
  budgetCents: bigint,
  spentCents: bigint,
) {
  const current = monthOf(today) === month
  const when = current ? "" : ` em ${formatMonthLabel(month)}`
  if (threshold === 80) {
    const percent = percentUsed(spentCents, budgetCents)
    const daysAfterToday = daysBetween(today, monthBounds(month).end)
    const tail = !current
      ? ""
      : daysAfterToday === 0
        ? " Hoje é o último dia do mês."
        : daysAfterToday === 1
          ? " Ainda falta 1 dia no mês."
          : ` Ainda faltam ${daysAfterToday} dias no mês.`
    return {
      title: `${percent}% do orçamento de ${name}`,
      body: `Você já usou ${percent}% do orçamento de ${name}${when}.${tail}`,
    }
  }
  const over = spentCents - budgetCents
  return {
    title: `Orçamento de ${name} atingido`,
    body:
      over > 0n
        ? `Você passou ${formatCents(over)} do orçamento de ${name} (${formatCents(budgetCents)})${when}. Dá para ajustar o valor ou segurar os próximos gastos.`
        : `Você chegou ao limite de ${formatCents(budgetCents)} em ${name}${when}.`,
  }
}

/**
 * Budget alerts (spec 6.5): 80% and 100%, at most one per threshold, category and month (the
 * notification's dedupeKey). Once 100% was notified, coming back to 80–99% says nothing.
 * Checks the current month and the future months that have budgets (card purchases land in
 * the month of the invoice). Returns how many notifications were created.
 */
export async function checkBudgetAlerts(ex: Executor, userId: string, today: IsoDate) {
  const current = monthOf(today)
  const budgets = await ex
    .select({
      categoryId: budget.categoryId,
      month: budget.month,
      amountCents: budget.amountCents,
      name: category.name,
    })
    .from(budget)
    .innerJoin(
      category,
      and(eq(category.userId, budget.userId), eq(category.id, budget.categoryId)),
    )
    .where(and(eq(budget.userId, userId), gte(budget.month, current)))
  if (budgets.length === 0) return 0
  const last = budgets.reduce((m, b) => (b.month > m ? b.month : m), current)
  const [spending, sent] = await Promise.all([
    spendingByRoot(ex, userId, current, last),
    ex
      .select({ key: notification.dedupeKey })
      .from(notification)
      .where(and(eq(notification.userId, userId), like(notification.dedupeKey, "budget:%"))),
  ])
  const done = new Set(sent.map((s) => s.key))
  let created = 0
  for (const b of budgets) {
    const spent = spending.get(b.month)?.get(b.categoryId) ?? 0n
    const threshold = reachedThreshold(spent, b.amountCents)
    if (!threshold) continue
    const key = (t: number) => `budget:${t}:${b.categoryId}:${b.month}`
    if (done.has(key(100)) || done.has(key(threshold))) continue
    const text = alertText(threshold, b.name, b.month, today, b.amountCents, spent)
    const ok = await notify(ex, userId, {
      type: "budget",
      ...text,
      link: `/orcamentos?mes=${b.month}`,
      dedupeKey: key(threshold),
    })
    if (ok) created++
  }
  return created
}

/**
 * Budget alerts after the user's transactions changed (spec 6.5: checked after each mutation).
 * Never fails the mutation that already happened: a problem here is only logged.
 */
export async function checkBudgetAlertsAfterChange(userId: string) {
  try {
    await checkBudgetAlerts(db, userId, await userToday(db, userId))
  } catch (error) {
    console.error("budget alerts check failed", error instanceof Error ? error.name : "unknown")
  }
}
