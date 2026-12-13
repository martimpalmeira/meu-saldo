"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { todayInTimeZone } from "@/lib/dates"
import { parseTransactionFilters } from "@/lib/transaction-filters"
import { idSchema } from "@/lib/validators/finance"
import {
  INSTALLMENT_SCOPES,
  TRANSACTION_STATUS_VALUES,
  transactionIdsSchema,
  transactionInputSchema,
} from "@/lib/validators/transactions"
import { listAccounts } from "@/server/data/accounts"
import { checkBudgetAlertsAfterChange } from "@/server/data/budgets"
import { listCategories } from "@/server/data/categories"
import { listCreditCards } from "@/server/data/credit-cards"
import { getPreferences } from "@/server/data/preferences"
import {
  createTransaction,
  decodeCursor,
  deleteTransactions,
  getLastUsed,
  listDescriptionSuggestions,
  listTransactions,
  recategorizeTransactions,
  restoreTransactions,
  setTransactionsStatus,
  updateTransaction,
} from "@/server/data/transactions"
import { runAction } from "./_context"

/** Runs a mutation, then the budget alerts it may trigger (spec 6.5). */
async function withAlerts<T>(userId: string, work: Promise<T>): Promise<T> {
  const result = await work
  await checkBudgetAlertsAfterChange(userId)
  return result
}

/** Balances, totals and lists change everywhere after a transaction changes. */
function refresh() {
  revalidatePath("/", "layout")
}

export async function createTransactionAction(input: unknown) {
  const result = await runAction(transactionInputSchema, input, async (userId, values) => {
    const rows = await withAlerts(userId, createTransaction(userId, values))
    return { ids: rows.map((r) => r.id) }
  })
  if (result.ok) refresh()
  return result
}

export async function updateTransactionAction(input: unknown) {
  const result = await runAction(
    z.object({
      id: idSchema,
      values: transactionInputSchema,
      scope: z.enum(INSTALLMENT_SCOPES).default("single"),
    }),
    input,
    async (userId, { id, values, scope }) => {
      const rows = await withAlerts(userId, updateTransaction(userId, id, values, scope))
      return { ids: rows.map((r) => r.id) }
    },
  )
  if (result.ok) refresh()
  return result
}

/** Soft-deletes; the returned ids feed the "Desfazer" button. */
export async function deleteTransactionsAction(input: unknown) {
  const result = await runAction(
    transactionIdsSchema.extend({ scope: z.enum(INSTALLMENT_SCOPES).default("single") }),
    input,
    async (userId, { ids, scope }) => ({
      ids: await withAlerts(userId, deleteTransactions(userId, ids, scope)),
    }),
  )
  if (result.ok) refresh()
  return result
}

export async function restoreTransactionsAction(input: unknown) {
  const result = await runAction(transactionIdsSchema, input, async (userId, { ids }) => {
    await withAlerts(userId, restoreTransactions(userId, ids))
  })
  if (result.ok) refresh()
  return result
}

export async function setTransactionsStatusAction(input: unknown) {
  const result = await runAction(
    transactionIdsSchema.extend({ status: z.enum(TRANSACTION_STATUS_VALUES) }),
    input,
    (userId, { ids, status }) => withAlerts(userId, setTransactionsStatus(userId, ids, status)),
  )
  if (result.ok) refresh()
  return result
}

export async function recategorizeTransactionsAction(input: unknown) {
  const result = await runAction(
    transactionIdsSchema.extend({ categoryId: z.uuid("Escolha uma categoria.") }),
    input,
    (userId, { ids, categoryId }) =>
      withAlerts(userId, recategorizeTransactions(userId, ids, categoryId)),
  )
  if (result.ok) refresh()
  return result
}

const searchParamsSchema = z.record(
  z.string().max(20),
  z.union([z.string().max(200), z.array(z.string().max(200)).max(50)]),
)

/** Next page of the list. Filters come as the page's URL params and are parsed again here. */
export async function loadTransactionsPageAction(input: unknown) {
  return runAction(
    z.object({ params: searchParamsSchema, cursor: z.string().max(80).nullable() }),
    input,
    async (userId, { params, cursor }) => {
      const prefs = await getPreferences(userId)
      const filters = parseTransactionFilters(params, todayInTimeZone(prefs.timezone))
      return listTransactions(userId, filters, { cursor: decodeCursor(cursor) })
    },
  )
}

/** Everything the quick-add form needs, loaded when it opens. */
export async function getTransactionFormDataAction() {
  return runAction(z.undefined(), undefined, async (userId) => {
    const [prefs, accounts, cards, categories, suggestions, lastUsed] = await Promise.all([
      getPreferences(userId),
      listAccounts(userId, { includeArchived: true }),
      listCreditCards(userId, { includeArchived: true }),
      listCategories(userId, { includeArchived: true }),
      listDescriptionSuggestions(userId),
      getLastUsed(userId),
    ])
    return {
      today: todayInTimeZone(prefs.timezone),
      accounts: accounts.map((a) => ({
        id: a.id,
        name: a.name,
        icon: a.icon,
        color: a.color,
        archived: a.archivedAt !== null,
      })),
      cards: cards.map((c) => ({
        id: c.id,
        name: c.name,
        closingDay: c.closingDay,
        dueDay: c.dueDay,
        archived: c.archivedAt !== null,
      })),
      categories: categories.map((c) => ({
        id: c.id,
        name: c.name,
        kind: c.kind,
        icon: c.icon,
        color: c.color,
        parentId: c.parentId,
        archived: c.archivedAt !== null,
      })),
      suggestions,
      lastAccountId: lastUsed.accountId,
      lastCardId: lastUsed.creditCardId,
    }
  })
}

export type TransactionFormData = Extract<
  Awaited<ReturnType<typeof getTransactionFormDataAction>>,
  { ok: true }
>["data"]
