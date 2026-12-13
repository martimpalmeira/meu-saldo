import "server-only"

import {
  and,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  lte,
  ne,
  or,
  type SQL,
  sql,
} from "drizzle-orm"
import { alias } from "drizzle-orm/pg-core"
import { v7 as uuidv7 } from "uuid"
import type { IsoDate } from "@/lib/dates"
import { periodRange, type TransactionFilters } from "@/lib/transaction-filters"
import type { TransactionInput } from "@/lib/validators/transactions"
import { db } from "@/server/db"
import { category, financialAccount, transaction } from "@/server/db/schema"
import type { CategoryKind, TransactionStatus } from "@/server/db/schema/finance"
import { NotFoundError, UserFacingError } from "@/server/errors"

/*
 * Transactions (spec 5, 6.2, 7.4). Every query filters by the session's userId and skips
 * soft-deleted rows. A transfer is two rows sharing transferGroupId: the "out" row on the
 * source account and the "in" row on the destination; both are always changed together.
 */

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]
type Executor = Tx | typeof db

export type TransactionRow = typeof transaction.$inferSelect

/** How long deleted rows stay restorable before being purged. */
const UNDO_RETENTION = sql`interval '1 day'`

const signed = sql<string>`CASE WHEN ${transaction.direction} = 'in' THEN ${transaction.amountCents} ELSE -${transaction.amountCents} END`

function alive(userId: string) {
  return and(eq(transaction.userId, userId), isNull(transaction.deletedAt))
}

/* ------------------------------------------------------------------ validation helpers */

async function requireAccount(
  ex: Executor,
  userId: string,
  accountId: string,
  allowArchived: boolean,
) {
  const [row] = await ex
    .select({ id: financialAccount.id, archivedAt: financialAccount.archivedAt })
    .from(financialAccount)
    .where(and(eq(financialAccount.userId, userId), eq(financialAccount.id, accountId)))
  if (!row) throw new NotFoundError("Não encontramos essa conta.")
  if (row.archivedAt && !allowArchived) {
    throw new UserFacingError("Essa conta está arquivada. Restaure-a para usar de novo.")
  }
}

async function requireCategory(
  ex: Executor,
  userId: string,
  categoryId: string,
  kind: CategoryKind,
  allowArchived: boolean,
) {
  const [row] = await ex
    .select({ kind: category.kind, archivedAt: category.archivedAt })
    .from(category)
    .where(and(eq(category.userId, userId), eq(category.id, categoryId)))
  if (!row) throw new NotFoundError("Não encontramos essa categoria.")
  if (row.kind !== kind) {
    throw new UserFacingError(
      kind === "expense"
        ? "Escolha uma categoria de despesa."
        : "Escolha uma categoria de receita.",
    )
  }
  if (row.archivedAt && !allowArchived) {
    throw new UserFacingError("Essa categoria está arquivada. Restaure-a para usar de novo.")
  }
}

/** Rows to insert for an input. Transfers produce the "out" and the "in" leg. */
function rowsFor(userId: string, input: TransactionInput) {
  const base = {
    userId,
    amountCents: input.amountCents,
    date: input.date,
    reportDate: input.date,
    description: input.description,
    notes: input.notes,
    status: input.status,
    tags: input.tags,
  }
  if (input.type === "transfer") {
    const transferGroupId = uuidv7()
    return [
      {
        ...base,
        type: "transfer" as const,
        direction: "out" as const,
        accountId: input.fromAccountId,
        transferGroupId,
      },
      {
        ...base,
        type: "transfer" as const,
        direction: "in" as const,
        accountId: input.toAccountId,
        transferGroupId,
      },
    ]
  }
  return [
    {
      ...base,
      type: input.type,
      direction: input.type === "income" ? ("in" as const) : ("out" as const),
      categoryId: input.categoryId,
      accountId: input.accountId,
    },
  ]
}

/** Validates references of an input; ids equal to `current` may stay even if archived. */
async function validateRefs(
  ex: Executor,
  userId: string,
  input: TransactionInput,
  current: { accountIds: Set<string>; categoryId: string | null } = {
    accountIds: new Set(),
    categoryId: null,
  },
) {
  if (input.type === "transfer") {
    await requireAccount(
      ex,
      userId,
      input.fromAccountId,
      current.accountIds.has(input.fromAccountId),
    )
    await requireAccount(ex, userId, input.toAccountId, current.accountIds.has(input.toAccountId))
    return
  }
  await requireAccount(ex, userId, input.accountId, current.accountIds.has(input.accountId))
  await requireCategory(
    ex,
    userId,
    input.categoryId,
    input.type,
    current.categoryId === input.categoryId,
  )
}

/** The row plus the other leg when it is a transfer. */
async function loadGroup(ex: Executor, userId: string, id: string) {
  const [row] = await ex
    .select()
    .from(transaction)
    .where(and(alive(userId), eq(transaction.id, id)))
  if (!row) throw new NotFoundError("Não encontramos esse lançamento. Ele pode ter sido excluído.")
  if (!row.transferGroupId) return [row]
  return ex
    .select()
    .from(transaction)
    .where(and(alive(userId), eq(transaction.transferGroupId, row.transferGroupId)))
}

/** Expands ids with the other leg of any transfer among them (only the user's live rows). */
async function expandIds(ex: Executor, userId: string, ids: string[], deleted = false) {
  const own = and(
    eq(transaction.userId, userId),
    deleted ? isNotNull(transaction.deletedAt) : isNull(transaction.deletedAt),
  )
  const rows = await ex
    .select({ id: transaction.id, transferGroupId: transaction.transferGroupId })
    .from(transaction)
    .where(and(own, inArray(transaction.id, ids)))
  const groups = rows.map((r) => r.transferGroupId).filter((g): g is string => g !== null)
  if (groups.length === 0) return rows.map((r) => r.id)
  const legs = await ex
    .select({ id: transaction.id })
    .from(transaction)
    .where(and(own, inArray(transaction.transferGroupId, groups)))
  return [...new Set([...rows.map((r) => r.id), ...legs.map((r) => r.id)])]
}

/** Removes for good the rows deleted more than a day ago (undo window is over). */
export async function purgeDeleted(ex: Executor, userId: string) {
  await ex
    .delete(transaction)
    .where(
      and(
        eq(transaction.userId, userId),
        isNotNull(transaction.deletedAt),
        lt(transaction.deletedAt, sql`now() - ${UNDO_RETENTION}`),
      ),
    )
}

/* ------------------------------------------------------------------ mutations */

export async function createTransaction(userId: string, input: TransactionInput) {
  return db.transaction(async (tx) => {
    await validateRefs(tx, userId, input)
    const rows = await tx.insert(transaction).values(rowsFor(userId, input)).returning()
    return rows
  })
}

/**
 * Updates a transaction (both legs of a transfer). Changing to or from a transfer replaces the
 * rows, since the number of rows changes.
 */
export async function updateTransaction(userId: string, id: string, input: TransactionInput) {
  return db.transaction(async (tx) => {
    const group = await loadGroup(tx, userId, id)
    const first = group[0]!
    await validateRefs(tx, userId, input, {
      accountIds: new Set(group.map((r) => r.accountId).filter((a): a is string => a !== null)),
      categoryId: first.categoryId,
    })

    const wasTransfer = first.type === "transfer"
    const isTransfer = input.type === "transfer"
    if (wasTransfer !== isTransfer) {
      await tx.delete(transaction).where(
        and(
          eq(transaction.userId, userId),
          inArray(
            transaction.id,
            group.map((r) => r.id),
          ),
        ),
      )
      return tx.insert(transaction).values(rowsFor(userId, input)).returning()
    }

    const common = {
      amountCents: input.amountCents,
      date: input.date,
      reportDate: input.date,
      description: input.description,
      notes: input.notes,
      status: input.status,
      tags: input.tags,
    }
    if (input.type === "transfer") {
      const updated: TransactionRow[] = []
      for (const leg of group) {
        const [row] = await tx
          .update(transaction)
          .set({
            ...common,
            accountId: leg.direction === "out" ? input.fromAccountId : input.toAccountId,
          })
          .where(and(eq(transaction.userId, userId), eq(transaction.id, leg.id)))
          .returning()
        updated.push(row!)
      }
      return updated
    }
    return tx
      .update(transaction)
      .set({
        ...common,
        type: input.type,
        direction: input.type === "income" ? "in" : "out",
        categoryId: input.categoryId,
        accountId: input.accountId,
      })
      .where(and(eq(transaction.userId, userId), eq(transaction.id, first.id)))
      .returning()
  })
}

/** Soft-deletes (both legs of transfers). Returns the ids, used by "Desfazer". */
export async function deleteTransactions(userId: string, ids: string[]) {
  return db.transaction(async (tx) => {
    const all = await expandIds(tx, userId, ids)
    if (all.length === 0) throw new NotFoundError("Não encontramos esses lançamentos.")
    await purgeDeleted(tx, userId)
    await tx
      .update(transaction)
      .set({ deletedAt: new Date() })
      .where(and(alive(userId), inArray(transaction.id, all)))
    return all
  })
}

export async function restoreTransactions(userId: string, ids: string[]) {
  return db.transaction(async (tx) => {
    const all = await expandIds(tx, userId, ids, true)
    if (all.length === 0) {
      throw new UserFacingError("Não deu para desfazer. O lançamento já foi apagado de vez.")
    }
    await tx
      .update(transaction)
      .set({ deletedAt: null })
      .where(and(eq(transaction.userId, userId), inArray(transaction.id, all)))
    return all
  })
}

export async function setTransactionsStatus(
  userId: string,
  ids: string[],
  status: TransactionStatus,
) {
  await db.transaction(async (tx) => {
    const all = await expandIds(tx, userId, ids)
    if (all.length === 0) throw new NotFoundError("Não encontramos esses lançamentos.")
    await tx
      .update(transaction)
      .set({ status })
      .where(and(alive(userId), inArray(transaction.id, all)))
  })
}

/** Moves the selected expenses (or incomes) to another category of the same kind. */
export async function recategorizeTransactions(userId: string, ids: string[], categoryId: string) {
  await db.transaction(async (tx) => {
    const rows = await tx
      .select({ id: transaction.id, type: transaction.type })
      .from(transaction)
      .where(and(alive(userId), inArray(transaction.id, ids)))
    if (rows.length === 0) throw new NotFoundError("Não encontramos esses lançamentos.")
    if (rows.some((r) => r.type === "transfer")) {
      throw new UserFacingError("Transferências não têm categoria. Tire-as da seleção.")
    }
    const kinds = new Set(rows.map((r) => r.type))
    if (kinds.size > 1) {
      throw new UserFacingError("Selecione só despesas ou só receitas para mudar a categoria.")
    }
    await requireCategory(tx, userId, categoryId, rows[0]!.type as CategoryKind, false)
    await tx
      .update(transaction)
      .set({ categoryId })
      .where(
        and(
          alive(userId),
          inArray(
            transaction.id,
            rows.map((r) => r.id),
          ),
        ),
      )
  })
}

/* ------------------------------------------------------------------ queries */

/** WHERE clause for the list and its totals (spec 7.4 filters). */
function filterConditions(userId: string, filters: TransactionFilters): SQL | undefined {
  const { from, to } = periodRange(filters.period)
  const conditions: (SQL | undefined)[] = [alive(userId)]
  if (from) conditions.push(gte(transaction.date, from))
  if (to) conditions.push(lte(transaction.date, to))
  if (filters.type) conditions.push(eq(transaction.type, filters.type))
  if (filters.accountIds.length > 0) {
    conditions.push(inArray(transaction.accountId, filters.accountIds))
  } else {
    // Without an account filter a transfer shows once (its "out" row).
    conditions.push(or(ne(transaction.type, "transfer"), eq(transaction.direction, "out")))
  }
  if (filters.categoryIds.length > 0) {
    conditions.push(
      inArray(
        transaction.categoryId,
        db
          .select({ id: category.id })
          .from(category)
          .where(
            and(
              eq(category.userId, userId),
              or(
                inArray(category.id, filters.categoryIds),
                inArray(category.parentId, filters.categoryIds),
              ),
            ),
          ),
      ),
    )
  }
  if (filters.status) conditions.push(eq(transaction.status, filters.status))
  if (filters.minCents !== null) conditions.push(gte(transaction.amountCents, filters.minCents))
  if (filters.maxCents !== null) conditions.push(lte(transaction.amountCents, filters.maxCents))
  if (filters.search) {
    const pattern = `%${filters.search.replace(/[\\%_]/g, (c) => `\\${c}`)}%`
    conditions.push(
      sql`(unaccent(${transaction.description}) ILIKE unaccent(${pattern}) OR unaccent(coalesce(${transaction.notes}, '')) ILIKE unaccent(${pattern}))`,
    )
  }
  if (filters.tag) {
    conditions.push(
      sql`EXISTS (SELECT 1 FROM unnest(${transaction.tags}) AS t(tag) WHERE lower(t.tag) = lower(${filters.tag}))`,
    )
  }
  return and(...conditions)
}

const parentCategory = alias(category, "parent_category")
const otherLeg = alias(transaction, "other_leg")
const otherAccount = alias(financialAccount, "other_account")

export type TransactionListItem = Awaited<ReturnType<typeof selectList>>[number]

function selectList(where: SQL | undefined, limit: number) {
  return db
    .select({
      id: transaction.id,
      type: transaction.type,
      direction: transaction.direction,
      amountCents: transaction.amountCents,
      date: transaction.date,
      description: transaction.description,
      notes: transaction.notes,
      status: transaction.status,
      tags: transaction.tags,
      transferGroupId: transaction.transferGroupId,
      categoryId: transaction.categoryId,
      categoryName: category.name,
      categoryIcon: category.icon,
      categoryColor: category.color,
      parentCategoryName: parentCategory.name,
      accountId: transaction.accountId,
      accountName: financialAccount.name,
      counterpartAccountId: otherLeg.accountId,
      counterpartAccountName: otherAccount.name,
    })
    .from(transaction)
    .leftJoin(
      category,
      and(eq(category.userId, transaction.userId), eq(category.id, transaction.categoryId)),
    )
    .leftJoin(
      parentCategory,
      and(eq(parentCategory.userId, category.userId), eq(parentCategory.id, category.parentId)),
    )
    .leftJoin(
      financialAccount,
      and(
        eq(financialAccount.userId, transaction.userId),
        eq(financialAccount.id, transaction.accountId),
      ),
    )
    .leftJoin(
      otherLeg,
      and(
        eq(otherLeg.userId, transaction.userId),
        eq(otherLeg.transferGroupId, transaction.transferGroupId),
        ne(otherLeg.id, transaction.id),
        isNull(otherLeg.deletedAt),
      ),
    )
    .leftJoin(
      otherAccount,
      and(eq(otherAccount.userId, otherLeg.userId), eq(otherAccount.id, otherLeg.accountId)),
    )
    .where(where)
    .orderBy(desc(transaction.date), desc(transaction.id))
    .limit(limit)
}

export type Cursor = { date: IsoDate; id: string }

export function encodeCursor(c: Cursor) {
  return `${c.date}_${c.id}`
}

export function decodeCursor(value: string | null | undefined): Cursor | null {
  if (!value) return null
  const m = /^(\d{4}-\d{2}-\d{2})_([0-9a-f-]{36})$/i.exec(value)
  return m ? { date: m[1]!, id: m[2]! } : null
}

/**
 * A page of transactions, newest first, with the net total of each day on the page (computed
 * in SQL over all of that day's matching rows, not only the loaded ones).
 */
export async function listTransactions(
  userId: string,
  filters: TransactionFilters,
  opts: { cursor?: Cursor | null; limit?: number } = {},
) {
  const limit = Math.min(Math.max(opts.limit ?? 50, 1), 200)
  const base = filterConditions(userId, filters)
  const where = opts.cursor
    ? and(
        base,
        sql`(${transaction.date}, ${transaction.id}) < (${opts.cursor.date}::date, ${opts.cursor.id}::uuid)`,
      )
    : base
  const rows = await selectList(where, limit + 1)
  const items = rows.slice(0, limit)
  const last = items.at(-1)
  const nextCursor =
    rows.length > limit && last ? encodeCursor({ date: last.date, id: last.id }) : null

  const dates = [...new Set(items.map((i) => i.date))]
  const dayTotals: Record<string, bigint> = {}
  if (dates.length > 0) {
    // Transfers move money between the user's own accounts: they only count when looking at
    // specific accounts.
    const counted =
      filters.accountIds.length > 0 ? sql`TRUE` : sql`${transaction.type} <> 'transfer'`
    const totals = await db
      .select({ date: transaction.date, total: sql<string>`COALESCE(SUM(${signed}), 0)` })
      .from(transaction)
      .where(and(base, inArray(transaction.date, dates), counted))
      .groupBy(transaction.date)
    for (const t of totals) dayTotals[t.date] = BigInt(t.total)
  }
  return { items, nextCursor, dayTotals }
}

/** Income, expenses and result of everything matching the filters (transfers excluded). */
export async function getTransactionTotals(userId: string, filters: TransactionFilters) {
  const [row] = await db
    .select({
      income: sql<string>`COALESCE(SUM(${transaction.amountCents}) FILTER (WHERE ${transaction.type} = 'income'), 0)`,
      expense: sql<string>`COALESCE(SUM(${transaction.amountCents}) FILTER (WHERE ${transaction.type} = 'expense'), 0)`,
      count: sql<number>`COUNT(*)::int`,
    })
    .from(transaction)
    .where(filterConditions(userId, filters))
  const income = BigInt(row?.income ?? "0")
  const expense = BigInt(row?.expense ?? "0")
  return { income, expense, result: income - expense, count: row?.count ?? 0 }
}

/** Income and expenses whose reportDate is in [from, to] (paid and pending; no transfers). */
export async function getPeriodSummary(userId: string, from: IsoDate, to: IsoDate) {
  const [row] = await db
    .select({
      income: sql<string>`COALESCE(SUM(${transaction.amountCents}) FILTER (WHERE ${transaction.type} = 'income'), 0)`,
      expense: sql<string>`COALESCE(SUM(${transaction.amountCents}) FILTER (WHERE ${transaction.type} = 'expense'), 0)`,
    })
    .from(transaction)
    .where(and(alive(userId), gte(transaction.reportDate, from), lte(transaction.reportDate, to)))
  const income = BigInt(row?.income ?? "0")
  const expense = BigInt(row?.expense ?? "0")
  return { income, expense, result: income - expense }
}

/**
 * Balance of each account (spec 6.2): current = initial + paid movements; projected = current
 * + pending movements dated up to `until` (end of the month).
 */
export async function getAccountBalances(userId: string, until: IsoDate) {
  const rows = await db
    .select({
      id: financialAccount.id,
      initial: financialAccount.initialBalanceCents,
      paid: sql<string>`COALESCE(SUM(${signed}) FILTER (WHERE ${transaction.status} = 'paid'), 0)`,
      pending: sql<string>`COALESCE(SUM(${signed}) FILTER (WHERE ${transaction.status} = 'pending' AND ${transaction.date} <= ${until}::date), 0)`,
    })
    .from(financialAccount)
    .leftJoin(
      transaction,
      and(
        eq(transaction.userId, financialAccount.userId),
        eq(transaction.accountId, financialAccount.id),
        isNull(transaction.deletedAt),
      ),
    )
    .where(eq(financialAccount.userId, userId))
    .groupBy(financialAccount.id)
  const balances = new Map<string, { current: bigint; projected: bigint }>()
  for (const r of rows) {
    const current = r.initial + BigInt(r.paid)
    balances.set(r.id, { current, projected: current + BigInt(r.pending) })
  }
  return balances
}

/** Total of the active accounts marked "somar no saldo total": current and projected. */
export async function getBalanceTotals(userId: string, until: IsoDate) {
  const [balances, accounts] = await Promise.all([
    getAccountBalances(userId, until),
    db
      .select({ id: financialAccount.id })
      .from(financialAccount)
      .where(
        and(
          eq(financialAccount.userId, userId),
          eq(financialAccount.includeInTotal, true),
          isNull(financialAccount.archivedAt),
        ),
      ),
  ])
  let current = 0n
  let projected = 0n
  for (const { id } of accounts) {
    const b = balances.get(id)
    if (!b) continue
    current += b.current
    projected += b.projected
  }
  return { current, projected }
}

export type DescriptionSuggestion = {
  description: string
  type: "expense" | "income"
  categoryId: string
}

/**
 * Previous descriptions of the user with the category used the last time (spec 6.7:
 * suggest the category from similar descriptions). Most recent first.
 */
export async function listDescriptionSuggestions(userId: string, limit = 300) {
  const result = await db.execute<{
    description: string
    type: "expense" | "income"
    category_id: string
  }>(sql`
    SELECT description, type, category_id FROM (
      SELECT DISTINCT ON (lower(${transaction.description}), ${transaction.type})
        ${transaction.description} AS description, ${transaction.type} AS type,
        ${transaction.categoryId} AS category_id, ${transaction.date} AS date,
        ${transaction.createdAt} AS created_at
      FROM ${transaction}
      WHERE ${transaction.userId} = ${userId} AND ${transaction.deletedAt} IS NULL
        AND ${transaction.type} <> 'transfer' AND ${transaction.description} <> ''
      ORDER BY lower(${transaction.description}), ${transaction.type}, ${transaction.date} DESC, ${transaction.createdAt} DESC
    ) s
    ORDER BY date DESC, created_at DESC
    LIMIT ${limit}
  `)
  return result.rows.map((r): DescriptionSuggestion => ({
    description: r.description,
    type: r.type,
    categoryId: r.category_id,
  }))
}

/** Account and category the user used most recently (form defaults). */
export async function getLastUsed(userId: string) {
  const [row] = await db
    .select({ accountId: transaction.accountId })
    .from(transaction)
    .where(and(alive(userId), ne(transaction.type, "transfer")))
    .orderBy(desc(transaction.createdAt))
    .limit(1)
  return { accountId: row?.accountId ?? null }
}

/** Live transactions per category id (for the categories screen). */
export async function getCategoryUsage(userId: string) {
  const rows = await db
    .select({ categoryId: transaction.categoryId, count: sql<number>`COUNT(*)::int` })
    .from(transaction)
    .where(and(alive(userId), isNotNull(transaction.categoryId)))
    .groupBy(transaction.categoryId)
  const usage: Record<string, number> = {}
  for (const r of rows) if (r.categoryId) usage[r.categoryId] = r.count
  return usage
}

/** The transaction (both legs for a transfer). Throws NotFoundError for other users' ids. */
export function getTransaction(userId: string, id: string) {
  return loadGroup(db, userId, id)
}
