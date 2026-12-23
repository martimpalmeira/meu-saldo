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
import { installmentDate, invoiceForPurchase } from "@/lib/invoice"
import { splitInstallments } from "@/lib/money"
import { periodRange, type TransactionFilters } from "@/lib/transaction-filters"
import type { InstallmentScope, TransactionInput } from "@/lib/validators/transactions"
import { db } from "@/server/db"
import {
  category,
  clientRequest,
  creditCard,
  financialAccount,
  recurringRule,
  transaction,
} from "@/server/db/schema"
import type { CategoryKind, TransactionStatus } from "@/server/db/schema/finance"
import { NotFoundError, UserFacingError } from "@/server/errors"
import {
  type Executor,
  ensureInvoice,
  invoicesOf,
  refreshInvoices,
  requireCard,
} from "./invoice-core"
import {
  catchUpRule,
  createRule,
  endRuleFrom,
  occurrencesInScope,
  reopenRulesFor,
} from "./recurrences"

/*
 * Transactions (spec 5, 6.2, 6.3, 7.4). Every query filters by the session's userId and skips
 * soft-deleted rows. A transfer is two rows sharing transferGroupId: the "out" row on the
 * source account and the "in" row on the destination; both are always changed together.
 * Card purchases point to an invoice; an installment purchase is one row per installment
 * (sharing installmentGroupId), each in the following invoice. Invoice payments are transfers
 * whose "in" leg is on the card. Occurrences of a recurring rule point to it (recurringRuleId);
 * edits and deletions on them may reach the other occurrences and the rule (spec 6.4).
 */

export type TransactionRow = typeof transaction.$inferSelect
type NewRow = typeof transaction.$inferInsert

/** How long deleted rows stay restorable before being purged. */
const UNDO_RETENTION = sql`interval '1 day'`

const signed = sql<string>`CASE WHEN ${transaction.direction} = 'in' THEN ${transaction.amountCents} ELSE -${transaction.amountCents} END`

function alive(userId: string) {
  return and(eq(transaction.userId, userId), isNull(transaction.deletedAt))
}

const notNull = <T>(v: T | null): v is T => v !== null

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

const cardOf = (input: TransactionInput) => (input.type === "expense" ? input.creditCardId : null)

/**
 * Rows to insert for an input. Transfers produce the "out" and the "in" leg; card purchases
 * one row per installment, each in its invoice (created when missing). Card purchases are
 * always "paid": they only weigh on an account when the invoice is paid.
 */
async function rowsFor(ex: Executor, userId: string, input: TransactionInput): Promise<NewRow[]> {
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
        type: "transfer",
        direction: "out",
        accountId: input.fromAccountId,
        transferGroupId,
      },
      {
        ...base,
        type: "transfer",
        direction: "in",
        accountId: input.toAccountId,
        transferGroupId,
      },
    ]
  }
  const cardId = cardOf(input)
  if (input.type === "expense" && cardId) {
    const card = await requireCard(ex, userId, cardId, true)
    const count = input.installments
    const amounts = splitInstallments(input.amountCents, count)
    const installmentGroupId = count > 1 ? uuidv7() : null
    const rows: NewRow[] = []
    for (let i = 0; i < count; i++) {
      const invoice = await ensureInvoice(
        ex,
        userId,
        card.id,
        invoiceForPurchase(card, input.date, i),
      )
      rows.push({
        ...base,
        type: "expense",
        direction: "out",
        amountCents: amounts[i]!,
        date: installmentDate(input.date, i),
        reportDate: invoice.dueDate,
        status: "paid",
        categoryId: input.categoryId,
        creditCardId: card.id,
        invoiceId: invoice.id,
        installmentGroupId,
        installmentNumber: installmentGroupId ? i + 1 : null,
        installmentTotal: installmentGroupId ? count : null,
      })
    }
    return rows
  }
  return [
    {
      ...base,
      type: input.type,
      direction: input.type === "income" ? "in" : "out",
      categoryId: input.categoryId,
      accountId: input.accountId!,
    },
  ]
}

type CurrentRefs = { accountIds: Set<string>; cardIds: Set<string>; categoryId: string | null }

/** Validates references of an input; ids equal to `current` may stay even if archived. */
async function validateRefs(
  ex: Executor,
  userId: string,
  input: TransactionInput,
  current: CurrentRefs = { accountIds: new Set(), cardIds: new Set(), categoryId: null },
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
  const cardId = cardOf(input)
  if (cardId) await requireCard(ex, userId, cardId, current.cardIds.has(cardId))
  else await requireAccount(ex, userId, input.accountId!, current.accountIds.has(input.accountId!))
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
  const groups = rows.map((r) => r.transferGroupId).filter(notNull)
  if (groups.length === 0) return rows.map((r) => r.id)
  const legs = await ex
    .select({ id: transaction.id })
    .from(transaction)
    .where(and(own, inArray(transaction.transferGroupId, groups)))
  return [...new Set([...rows.map((r) => r.id), ...legs.map((r) => r.id)])]
}

/** Live installments of the same purchase within the scope ("this", "this and next", "all"). */
async function installmentsInScope(
  ex: Executor,
  userId: string,
  ids: string[],
  scope: InstallmentScope,
) {
  if (scope === "single") return ids
  const rows = await ex
    .select({
      id: transaction.id,
      groupId: transaction.installmentGroupId,
      number: transaction.installmentNumber,
    })
    .from(transaction)
    .where(and(alive(userId), inArray(transaction.id, ids)))
  const result = new Set(ids)
  for (const r of rows) {
    if (!r.groupId) continue
    const siblings = await ex
      .select({ id: transaction.id })
      .from(transaction)
      .where(
        and(
          alive(userId),
          eq(transaction.installmentGroupId, r.groupId),
          scope === "following" ? gte(transaction.installmentNumber, r.number!) : undefined,
        ),
      )
    for (const s of siblings) result.add(s.id)
  }
  return [...result]
}

/** Postgres unique violation (possibly wrapped by Drizzle). */
function isUniqueViolation(error: unknown): boolean {
  const code = (e: unknown) =>
    typeof e === "object" && e !== null && "code" in e ? (e as { code: unknown }).code : null
  return (
    code(error) === "23505" ||
    (typeof error === "object" &&
      error !== null &&
      "cause" in error &&
      code(error.cause) === "23505")
  )
}

/**
 * Occurrences of recurring rules reached by a deletion in `scope` ("esta e as próximas" or
 * "todas as futuras"); those rules end on the date of the occurrence the user picked.
 */
async function recurringInScope(
  ex: Executor,
  userId: string,
  ids: string[],
  scope: InstallmentScope,
) {
  if (scope === "single") return []
  const rows = await ex
    .select({ id: transaction.id, ruleId: transaction.recurringRuleId, date: transaction.date })
    .from(transaction)
    .where(and(alive(userId), inArray(transaction.id, ids), isNotNull(transaction.recurringRuleId)))
  const result: string[] = []
  for (const r of rows) {
    const reached = await occurrencesInScope(ex, userId, r.ruleId!, r.date, scope)
    result.push(...reached.map((o) => o.id))
    await endRuleFrom(ex, userId, r.ruleId!, r.date)
  }
  return result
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

/**
 * Creates a transaction. With "Repetir" it becomes the first occurrence of a new recurring rule,
 * and the occurrences already due (start date in the past) are created too; all are returned,
 * so "Desfazer" removes everything.
 *
 * `clientId` (made on the device) makes it idempotent: a submission already saved creates nothing
 * and returns no rows. Two at the same time are safe too: the second insert waits for the first.
 * If the transaction fails, the id is rolled back with it and can be used again.
 */
export async function createTransaction(
  userId: string,
  input: TransactionInput,
  clientId?: string,
): Promise<TransactionRow[]> {
  return db.transaction(async (tx) => {
    if (clientId) {
      const fresh = await tx
        .insert(clientRequest)
        .values({ userId, clientId })
        .onConflictDoNothing()
        .returning({ clientId: clientRequest.clientId })
      if (fresh.length === 0) return []
    }
    await validateRefs(tx, userId, input)
    let values = await rowsFor(tx, userId, input)
    let ruleId: string | null = null
    if (input.type !== "transfer" && input.repeat) {
      const rule = await createRule(
        tx,
        userId,
        {
          type: input.type,
          amountCents: input.amountCents,
          date: input.date,
          description: input.description,
          notes: input.notes,
          tags: input.tags,
          categoryId: input.categoryId,
          accountId: input.accountId,
          creditCardId: cardOf(input),
        },
        input.repeat,
      )
      ruleId = rule.id
      values = values.map((v) => ({ ...v, recurringRuleId: rule.id }))
    }
    let rows = await tx.insert(transaction).values(values).returning()
    if (ruleId) {
      await catchUpRule(tx, userId, ruleId)
      rows = await tx
        .select()
        .from(transaction)
        .where(and(alive(userId), eq(transaction.recurringRuleId, ruleId)))
        .orderBy(transaction.date)
    }
    await refreshInvoices(tx, userId, rows.map((r) => r.invoiceId).filter(notNull))
    return rows
  })
}

/** Far longer than any entry waits on a device. */
const CLIENT_REQUEST_RETENTION = sql`interval '6 months'`

/** Daily cron: forgets old submission ids. */
export async function purgeOldClientRequests() {
  const rows = await db
    .delete(clientRequest)
    .where(lt(clientRequest.createdAt, sql`now() - ${CLIENT_REQUEST_RETENTION}`))
    .returning({ clientId: clientRequest.clientId })
  return rows.length
}

const PAYMENT_LOCKED =
  "Esse lançamento é um pagamento de fatura. Para mudar, exclua e pague de novo na tela do cartão."

/**
 * Updates a transaction (both legs of a transfer). When the shape changes (to or from a
 * transfer, between account and card, or the number of installments) the rows are replaced.
 * Installments are edited in place within `scope`: amount (of each installment), description,
 * category, notes and tags go to every installment in the scope; a new date only to this one.
 */
export async function updateTransaction(
  userId: string,
  id: string,
  input: TransactionInput,
  scope: InstallmentScope = "single",
) {
  return db.transaction(async (tx) => {
    const group = await loadGroup(tx, userId, id)
    const first = group.find((r) => r.id === id) ?? group[0]!
    if (first.type === "transfer" && group.some((r) => r.creditCardId)) {
      throw new UserFacingError(PAYMENT_LOCKED)
    }
    await validateRefs(tx, userId, input, {
      accountIds: new Set(group.map((r) => r.accountId).filter(notNull)),
      cardIds: new Set(group.map((r) => r.creditCardId).filter(notNull)),
      categoryId: first.categoryId,
    })
    const touched = new Set(group.map((r) => r.invoiceId).filter(notNull))

    let rows: TransactionRow[]
    if (first.recurringRuleId) {
      rows = await updateOccurrences(tx, userId, first, input, scope, touched)
    } else if (first.installmentGroupId) {
      rows = await updateInstallments(tx, userId, first, input, scope)
    } else {
      const wasTransfer = first.type === "transfer"
      const isTransfer = input.type === "transfer"
      const wasCard = first.creditCardId !== null
      const newCard = cardOf(input)
      const reshape =
        wasTransfer !== isTransfer ||
        wasCard ||
        newCard !== null ||
        (input.type === "expense" && input.installments > 1)
      if (reshape) {
        await tx.delete(transaction).where(
          and(
            eq(transaction.userId, userId),
            inArray(
              transaction.id,
              group.map((r) => r.id),
            ),
          ),
        )
        rows = await tx
          .insert(transaction)
          .values(await rowsFor(tx, userId, input))
          .returning()
      } else {
        rows = await updateInPlace(tx, userId, group, input)
      }
    }
    for (const r of rows) if (r.invoiceId) touched.add(r.invoiceId)
    await refreshInvoices(tx, userId, touched)
    return rows
  })
}

async function updateInPlace(
  tx: Executor,
  userId: string,
  group: TransactionRow[],
  input: TransactionInput,
) {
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
      accountId: input.accountId!,
    })
    .where(and(eq(transaction.userId, userId), eq(transaction.id, group[0]!.id)))
    .returning()
}

/**
 * Edits occurrences of a recurring rule. "single": only this one. "following" / "all": the
 * occurrences in scope (see occurrencesInScope) and the rule itself, so the next ones are
 * created with the new values. Amount, description, category, notes, tags and the account or
 * card go to all of them; a new date (and the paid/pending choice) only to this one.
 */
async function updateOccurrences(
  tx: Executor,
  userId: string,
  row: TransactionRow,
  input: TransactionInput,
  scope: InstallmentScope,
  touched: Set<string>,
) {
  if (
    input.type === "transfer" ||
    input.type !== row.type ||
    (input.type === "expense" && input.installments > 1)
  ) {
    throw new UserFacingError(
      "Num lançamento recorrente não dá para mudar o tipo nem parcelar. Encerre a recorrência e lance de novo.",
    )
  }
  const ruleId = row.recurringRuleId!
  const cardId = cardOf(input)
  const card = cardId ? await requireCard(tx, userId, cardId, true) : null
  const targets =
    scope === "single" ? [row] : await occurrencesInScope(tx, userId, ruleId, row.date, scope)
  if (!targets.some((t) => t.id === row.id)) targets.push(row)

  for (const t of targets) {
    if (t.invoiceId) touched.add(t.invoiceId)
    const isThis = t.id === row.id
    const date = isThis ? input.date : t.date
    let source
    if (card) {
      const invoice = await ensureInvoice(tx, userId, card.id, invoiceForPurchase(card, date))
      touched.add(invoice.id)
      source = {
        accountId: null,
        creditCardId: card.id,
        invoiceId: invoice.id,
        reportDate: invoice.dueDate,
        status: "paid" as const,
      }
    } else {
      source = {
        accountId: input.accountId,
        creditCardId: null,
        invoiceId: null,
        reportDate: date,
        status: isThis ? input.status : t.status,
      }
    }
    try {
      await tx
        .update(transaction)
        .set({
          amountCents: input.amountCents,
          description: input.description,
          notes: input.notes,
          tags: input.tags,
          categoryId: input.categoryId,
          date,
          ...source,
        })
        .where(and(eq(transaction.userId, userId), eq(transaction.id, t.id)))
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new UserFacingError("Essa recorrência já tem um lançamento nesse dia.")
      }
      throw error
    }
  }

  if (scope !== "single") {
    await tx
      .update(recurringRule)
      .set({
        amountCents: input.amountCents,
        description: input.description,
        notes: input.notes,
        tags: input.tags,
        categoryId: input.categoryId,
        accountId: card ? null : input.accountId,
        creditCardId: card?.id ?? null,
      })
      .where(and(eq(recurringRule.userId, userId), eq(recurringRule.id, ruleId)))
  }
  return tx
    .select()
    .from(transaction)
    .where(
      and(
        alive(userId),
        inArray(
          transaction.id,
          targets.map((t) => t.id),
        ),
      ),
    )
}

async function updateInstallments(
  tx: Executor,
  userId: string,
  row: TransactionRow,
  input: TransactionInput,
  scope: InstallmentScope,
) {
  if (input.type !== "expense" || cardOf(input) !== row.creditCardId) {
    throw new UserFacingError(
      "Numa compra parcelada não dá para mudar o tipo nem o cartão. Exclua a compra e lance de novo.",
    )
  }
  const ids = await installmentsInScope(tx, userId, [row.id], scope)
  await tx
    .update(transaction)
    .set({
      amountCents: input.amountCents,
      description: input.description,
      notes: input.notes,
      tags: input.tags,
      categoryId: input.categoryId,
    })
    .where(and(alive(userId), inArray(transaction.id, ids)))
  if (input.date !== row.date) {
    const card = await requireCard(tx, userId, row.creditCardId!, true)
    const invoice = await ensureInvoice(tx, userId, card.id, invoiceForPurchase(card, input.date))
    await tx
      .update(transaction)
      .set({ date: input.date, reportDate: invoice.dueDate, invoiceId: invoice.id })
      .where(and(eq(transaction.userId, userId), eq(transaction.id, row.id)))
  }
  return tx
    .select()
    .from(transaction)
    .where(and(alive(userId), inArray(transaction.id, ids)))
}

/**
 * Soft-deletes (both legs of transfers; for installments, the ones in `scope`). Returns the
 * ids, used by "Desfazer".
 */
export async function deleteTransactions(
  userId: string,
  ids: string[],
  scope: InstallmentScope = "single",
) {
  return db.transaction(async (tx) => {
    const scoped = await installmentsInScope(tx, userId, ids, scope)
    const recurring = await recurringInScope(tx, userId, ids, scope)
    const all = await expandIds(tx, userId, [...new Set([...scoped, ...recurring])])
    if (all.length === 0) throw new NotFoundError("Não encontramos esses lançamentos.")
    await purgeDeleted(tx, userId)
    await tx
      .update(transaction)
      .set({ deletedAt: new Date() })
      .where(and(alive(userId), inArray(transaction.id, all)))
    await refreshInvoices(tx, userId, await invoicesOf(tx, userId, all))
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
    await refreshInvoices(tx, userId, await invoicesOf(tx, userId, all))
    await reopenRulesFor(tx, userId, all)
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
    // Card purchases have no status of their own: they are settled by the invoice.
    await tx
      .update(transaction)
      .set({ status })
      .where(
        and(
          alive(userId),
          inArray(transaction.id, all),
          or(ne(transaction.type, "expense"), isNull(transaction.creditCardId)),
        ),
      )
    await refreshInvoices(tx, userId, await invoicesOf(tx, userId, all))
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
  if (filters.accountIds.length > 0 || filters.cardIds.length > 0) {
    conditions.push(
      or(
        filters.accountIds.length > 0
          ? inArray(transaction.accountId, filters.accountIds)
          : undefined,
        filters.cardIds.length > 0 ? inArray(transaction.creditCardId, filters.cardIds) : undefined,
      ),
    )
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
const otherCard = alias(creditCard, "other_card")

export type TransactionListItem = Awaited<ReturnType<typeof selectList>>[number]

function selectList(where: SQL | undefined, limit: number) {
  return db
    .select({
      id: transaction.id,
      type: transaction.type,
      direction: transaction.direction,
      amountCents: transaction.amountCents,
      date: transaction.date,
      reportDate: transaction.reportDate,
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
      creditCardId: transaction.creditCardId,
      creditCardName: creditCard.name,
      counterpartCardName: otherCard.name,
      invoiceId: transaction.invoiceId,
      installmentGroupId: transaction.installmentGroupId,
      installmentNumber: transaction.installmentNumber,
      installmentTotal: transaction.installmentTotal,
      recurringRuleId: transaction.recurringRuleId,
      recurrenceFrequency: recurringRule.frequency,
      recurrenceInterval: recurringRule.interval,
      recurrenceStartDate: recurringRule.startDate,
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
    .leftJoin(
      creditCard,
      and(eq(creditCard.userId, transaction.userId), eq(creditCard.id, transaction.creditCardId)),
    )
    .leftJoin(
      otherCard,
      and(eq(otherCard.userId, otherLeg.userId), eq(otherCard.id, otherLeg.creditCardId)),
    )
    .leftJoin(
      recurringRule,
      and(
        eq(recurringRule.userId, transaction.userId),
        eq(recurringRule.id, transaction.recurringRuleId),
      ),
    )
    .where(where)
    .orderBy(desc(transaction.date), desc(transaction.id))
    .limit(limit)
}

/** Upper bound for one export; far above years of daily use, it only stops runaway queries. */
export const EXPORT_LIMIT = 100_000

/**
 * Live transactions for the CSV and LGPD exports, oldest first, a transfer once (its "out" row).
 * With a range, filters by `reportDate` like the reports, so the CSV matches the report totals.
 */
export async function listTransactionsForExport(
  userId: string,
  range?: { from: IsoDate; to: IsoDate },
) {
  const rows = await selectList(
    and(
      alive(userId),
      or(ne(transaction.type, "transfer"), eq(transaction.direction, "out")),
      range ? gte(transaction.reportDate, range.from) : undefined,
      range ? lte(transaction.reportDate, range.to) : undefined,
    ),
    EXPORT_LIMIT,
  )
  return rows.reverse()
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
      filters.accountIds.length > 0 || filters.cardIds.length > 0
        ? sql`TRUE`
        : sql`${transaction.type} <> 'transfer'`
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

/** Account or card the user used most recently for an expense or income (form defaults). */
export async function getLastUsed(userId: string) {
  const [row] = await db
    .select({ accountId: transaction.accountId, creditCardId: transaction.creditCardId })
    .from(transaction)
    .where(and(alive(userId), ne(transaction.type, "transfer")))
    .orderBy(desc(transaction.createdAt))
    .limit(1)
  return { accountId: row?.accountId ?? null, creditCardId: row?.creditCardId ?? null }
}

/** Purchases and payments of an invoice, newest first. */
export function listInvoiceTransactions(userId: string, invoiceId: string) {
  return selectList(and(alive(userId), eq(transaction.invoiceId, invoiceId)), 1000)
}

/** Live transactions per category id (for the categories screen). */
export async function getCategoryUsage(userId: string) {
  const rows = await db
    .select({ categoryId: transaction.categoryId, count: sql<number>`COUNT(*)::int` })
    .from(transaction)
    .where(and(alive(userId), isNotNull(transaction.categoryId)))
    .groupBy(transaction.categoryId)
  // Recurring rules count too: deleting their category also needs a new home for them.
  const rules = await db
    .select({ categoryId: recurringRule.categoryId, count: sql<number>`COUNT(*)::int` })
    .from(recurringRule)
    .where(eq(recurringRule.userId, userId))
    .groupBy(recurringRule.categoryId)
  const usage: Record<string, number> = {}
  for (const r of rows) if (r.categoryId) usage[r.categoryId] = r.count
  for (const r of rules) usage[r.categoryId] = (usage[r.categoryId] ?? 0) + r.count
  return usage
}

/** The transaction (both legs for a transfer). Throws NotFoundError for other users' ids. */
export function getTransaction(userId: string, id: string) {
  return loadGroup(db, userId, id)
}
