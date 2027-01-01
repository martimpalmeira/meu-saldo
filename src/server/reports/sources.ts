import "server-only"

import { and, eq, gte, isNotNull, isNull, lte, ne, sql } from "drizzle-orm"
import { alias } from "drizzle-orm/pg-core"
import { type AccountTypeKey, ACCOUNT_TYPES } from "@/lib/catalog/labels"
import { type IsoDate, type IsoMonth, monthBounds } from "@/lib/dates"
import { percentChange } from "@/lib/percent"
import { db } from "@/server/db"
import { category, creditCard, financialAccount, transaction } from "@/server/db/schema"

/*
 * Spending per account and credit card: how much left through each one, on what, and (for
 * accounts) the other money that moved there. Same rules as the rest of the report: amounts by
 * reportDate, so a card's total is the sum of its invoices due in the period, and transfers and
 * invoice payments are never spending. They only appear in `movement`, kept apart.
 */

/** A row of the report's main query: one category, type and account/card. */
export type SourceCategoryTotal = {
  categoryId: string | null
  type: "expense" | "income"
  accountId: string | null
  creditCardId: string | null
  total: bigint
  count: number
  pending: bigint
  installments: bigint
}

const alive = (userId: string) => and(eq(transaction.userId, userId), isNull(transaction.deletedAt))

/** Every account and card has its own id (UUID v7), so one key space is enough. */
const sourceId = sql<string>`COALESCE(${transaction.creditCardId}, ${transaction.accountId})`

/** Income and expenses of the period by category and account/card, in one pass. */
export async function totalsBySourceCategory(
  userId: string,
  from: IsoDate,
  to: IsoDate,
): Promise<SourceCategoryTotal[]> {
  const rows = await db
    .select({
      categoryId: transaction.categoryId,
      type: transaction.type,
      accountId: transaction.accountId,
      creditCardId: transaction.creditCardId,
      total: sql<string>`SUM(${transaction.amountCents})`,
      count: sql<number>`COUNT(*)::int`,
      pending: sql<string>`COALESCE(SUM(${transaction.amountCents}) FILTER (WHERE ${transaction.status} = 'pending'), 0)`,
      installments: sql<string>`COALESCE(SUM(${transaction.amountCents}) FILTER (WHERE ${transaction.installmentGroupId} IS NOT NULL), 0)`,
    })
    .from(transaction)
    .where(
      and(
        alive(userId),
        ne(transaction.type, "transfer"),
        gte(transaction.reportDate, from),
        lte(transaction.reportDate, to),
      ),
    )
    .groupBy(
      transaction.categoryId,
      transaction.type,
      transaction.accountId,
      transaction.creditCardId,
    )
  return rows.map((r) => ({
    ...r,
    type: r.type as "expense" | "income",
    total: BigInt(r.total),
    pending: BigInt(r.pending),
    installments: BigInt(r.installments),
  }))
}

/** The user's accounts and cards, archived ones too (they may have spending in the period). */
export async function listSources(userId: string) {
  const [accounts, cards] = await Promise.all([
    db
      .select({
        id: financialAccount.id,
        name: financialAccount.name,
        type: financialAccount.type,
        icon: financialAccount.icon,
        color: financialAccount.color,
      })
      .from(financialAccount)
      .where(eq(financialAccount.userId, userId))
      .orderBy(financialAccount.sortOrder, financialAccount.name),
    db
      .select({
        id: creditCard.id,
        name: creditCard.name,
        icon: creditCard.icon,
        color: creditCard.color,
      })
      .from(creditCard)
      .where(eq(creditCard.userId, userId))
      .orderBy(creditCard.sortOrder, creditCard.name),
  ])
  return [
    ...accounts.map((a) => ({ ...a, kind: "account" as const })),
    ...cards.map((c) => ({ ...c, kind: "card" as const, type: null })),
  ]
}

/** Expenses per account/card and month, for the 6-month trend. */
export async function expensesBySourceMonth(userId: string, from: IsoMonth, to: IsoMonth) {
  const month = sql<string>`to_char(${transaction.reportDate}, 'YYYY-MM')`
  const rows = await db
    .select({ sourceId, month, total: sql<string>`SUM(${transaction.amountCents})` })
    .from(transaction)
    .where(
      and(
        alive(userId),
        eq(transaction.type, "expense"),
        gte(transaction.reportDate, monthBounds(from).start),
        lte(transaction.reportDate, monthBounds(to).end),
      ),
    )
    .groupBy(sourceId, month)
  return new Map(rows.map((r) => [`${r.sourceId}:${r.month}`, BigInt(r.total)]))
}

const TOP_PER_SOURCE = 3

/** The biggest expenses of each account/card. */
export async function topExpensesBySource(userId: string, from: IsoDate, to: IsoDate) {
  const ranked = db
    .select({
      id: transaction.id,
      sourceId: sourceId.as("source_id"),
      date: transaction.date,
      description: transaction.description,
      amountCents: transaction.amountCents,
      installmentNumber: transaction.installmentNumber,
      installmentTotal: transaction.installmentTotal,
      categoryName: category.name,
      position:
        sql<number>`(ROW_NUMBER() OVER (PARTITION BY ${sourceId} ORDER BY ${transaction.amountCents} DESC, ${transaction.date} DESC, ${transaction.id}))::int`.as(
          "position",
        ),
    })
    .from(transaction)
    .leftJoin(
      category,
      and(eq(category.userId, transaction.userId), eq(category.id, transaction.categoryId)),
    )
    .where(
      and(
        alive(userId),
        eq(transaction.type, "expense"),
        gte(transaction.reportDate, from),
        lte(transaction.reportDate, to),
      ),
    )
    .as("ranked")
  return db
    .select()
    .from(ranked)
    .where(lte(ranked.position, TOP_PER_SOURCE))
    .orderBy(ranked.sourceId, ranked.position)
}

const otherLeg = alias(transaction, "other_leg")

/** Transfers in and out of each account; paying an invoice is told apart. */
export async function transfersByAccount(userId: string, from: IsoDate, to: IsoDate) {
  const isPayment = sql<boolean>`(${otherLeg.creditCardId} IS NOT NULL)`
  const rows = await db
    .select({
      accountId: transaction.accountId,
      direction: transaction.direction,
      isPayment,
      total: sql<string>`SUM(${transaction.amountCents})`,
    })
    .from(transaction)
    .leftJoin(
      otherLeg,
      and(
        eq(otherLeg.userId, transaction.userId),
        eq(otherLeg.transferGroupId, transaction.transferGroupId),
        ne(otherLeg.id, transaction.id),
        isNull(otherLeg.deletedAt),
      ),
    )
    .where(
      and(
        alive(userId),
        eq(transaction.type, "transfer"),
        isNotNull(transaction.accountId),
        gte(transaction.reportDate, from),
        lte(transaction.reportDate, to),
      ),
    )
    .groupBy(transaction.accountId, transaction.direction, isPayment)
  return rows.map((r) => ({ ...r, total: BigInt(r.total) }))
}

export type ReportSource = {
  id: string
  kind: "account" | "card"
  /** "Cartão de crédito", "Conta corrente"... */
  kindLabel: string
  name: string
  icon: string
  color: number
  /** Spent in the period. */
  totalCents: bigint
  share: number
  previousCents: bigint
  change: number | null
  /** Last 6 months up to the end of the period, oldest first. */
  sparkline: bigint[]
  count: number
  averageCents: bigint
  /** Expenses not paid yet (accounts) and the part that comes from installments. */
  pendingCents: bigint
  installmentsCents: bigint
  /** Top-level categories, biggest first; share of this account/card's spending. */
  categories: { id: string; name: string; color: number; totalCents: bigint; share: number }[]
  topExpenses: Awaited<ReturnType<typeof topExpensesBySource>>
  /** Everything that moved in the account (accounts only). */
  movement: {
    income: bigint
    transfersIn: bigint
    transfersOut: bigint
    invoicePayments: bigint
    net: bigint
  } | null
}

const share = (part: bigint, total: bigint) =>
  total > 0n ? Number((part * 10000n) / total) / 100 : 0

const descending = (a: { totalCents: bigint }, b: { totalCents: bigint }) =>
  a.totalCents === b.totalCents ? 0 : b.totalCents > a.totalCents ? 1 : -1

const sum = <T>(rows: T[], pick: (row: T) => bigint) => rows.reduce((a, r) => a + pick(r), 0n)

/** Combines the queries above. Pure. */
export function buildSources(input: {
  sources: Awaited<ReturnType<typeof listSources>>
  current: SourceCategoryTotal[]
  previous: SourceCategoryTotal[]
  monthly: Map<string, bigint>
  sparkMonths: IsoMonth[]
  top: Awaited<ReturnType<typeof topExpensesBySource>>
  transfers: Awaited<ReturnType<typeof transfersByAccount>>
  categories: Map<string, { name: string; color: number; parentId: string | null }>
}) {
  const idOf = (r: SourceCategoryTotal) => r.creditCardId ?? r.accountId
  const spending = input.current.filter((r) => r.type === "expense")
  const before = input.previous.filter((r) => r.type === "expense")
  const expense = sum(spending, (r) => r.total)
  const previousExpense = sum(before, (r) => r.total)

  const rows: ReportSource[] = input.sources
    .map((s) => {
      const own = spending.filter((r) => idOf(r) === s.id)
      const totalCents = sum(own, (r) => r.total)
      const previousCents = sum(
        before.filter((r) => idOf(r) === s.id),
        (r) => r.total,
      )
      const count = own.reduce((a, r) => a + r.count, 0)
      const byRoot = new Map<string, bigint>()
      for (const r of own) {
        if (!r.categoryId) continue
        const root = input.categories.get(r.categoryId)?.parentId ?? r.categoryId
        byRoot.set(root, (byRoot.get(root) ?? 0n) + r.total)
      }
      let movement: ReportSource["movement"] = null
      if (s.kind === "account") {
        const transfers = input.transfers.filter((t) => t.accountId === s.id)
        const income = sum(
          input.current.filter((r) => r.type === "income" && r.accountId === s.id),
          (r) => r.total,
        )
        const transfersIn = sum(
          transfers.filter((t) => t.direction === "in"),
          (t) => t.total,
        )
        const out = transfers.filter((t) => t.direction === "out")
        const invoicePayments = sum(
          out.filter((t) => t.isPayment),
          (t) => t.total,
        )
        const transfersOut = sum(out, (t) => t.total) - invoicePayments
        movement = {
          income,
          transfersIn,
          transfersOut,
          invoicePayments,
          net: income + transfersIn - totalCents - transfersOut - invoicePayments,
        }
      }
      return {
        id: s.id,
        kind: s.kind,
        kindLabel:
          s.kind === "card" ? "Cartão de crédito" : ACCOUNT_TYPES[s.type as AccountTypeKey].label,
        name: s.name,
        icon: s.icon,
        color: s.color,
        totalCents,
        share: share(totalCents, expense),
        previousCents,
        change: percentChange(totalCents, previousCents),
        sparkline: input.sparkMonths.map((m) => input.monthly.get(`${s.id}:${m}`) ?? 0n),
        count,
        averageCents: count > 0 ? totalCents / BigInt(count) : 0n,
        pendingCents: sum(own, (r) => r.pending),
        installmentsCents: sum(own, (r) => r.installments),
        categories: [...byRoot.entries()]
          .map(([id, total]) => ({
            id,
            name: input.categories.get(id)?.name ?? "Sem categoria",
            color: input.categories.get(id)?.color ?? 12,
            totalCents: total,
            share: share(total, totalCents),
          }))
          .sort(descending),
        topExpenses: input.top.filter((t) => t.sourceId === s.id),
        movement,
      }
    })
    // Accounts and cards with nothing to tell stay out of the report.
    .filter((s) => {
      const m = s.movement
      return (
        s.totalCents > 0n ||
        s.previousCents > 0n ||
        (m !== null && m.income + m.transfersIn + m.transfersOut + m.invoicePayments > 0n)
      )
    })
    .sort(descending)

  const cards = sum(
    spending.filter((r) => r.creditCardId),
    (r) => r.total,
  )
  const previousCards = sum(
    before.filter((r) => r.creditCardId),
    (r) => r.total,
  )
  return {
    rows,
    /** Credit card × straight from the accounts. */
    split: {
      cards,
      accounts: expense - cards,
      cardShare: share(cards, expense),
      previousCardShare: previousExpense > 0n ? share(previousCards, previousExpense) : null,
    },
  }
}
