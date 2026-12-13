import { beforeEach, describe, expect, it, vi } from "vitest"
import { todayInTimeZone } from "@/lib/dates"
import { EMPTY_FILTERS, type TransactionFilters } from "@/lib/transaction-filters"
import type { TransactionInput } from "@/lib/validators/transactions"
import {
  createTransactionAction,
  deleteTransactionsAction,
  getTransactionFormDataAction,
  loadTransactionsPageAction,
  recategorizeTransactionsAction,
  restoreTransactionsAction,
  setTransactionsStatusAction,
  updateTransactionAction,
} from "@/server/actions/transactions"
import { createAccount } from "@/server/data/accounts"
import { createCategory } from "@/server/data/categories"
import {
  createTransaction,
  deleteTransactions,
  getAccountBalances,
  getBalanceTotals,
  getCategoryUsage,
  getTransaction,
  getTransactionTotals,
  listDescriptionSuggestions,
  listTransactions,
  recategorizeTransactions,
  restoreTransactions,
  setTransactionsStatus,
  updateTransaction,
} from "@/server/data/transactions"
import { db } from "@/server/db"
import { transaction } from "@/server/db/schema"
import { createVerifiedUser, requestHeaders } from "./helpers"
import { current } from "./request-mock"

vi.mock("next/headers", async () => (await import("./request-mock")).nextHeadersMock)
vi.mock("next/cache", () => ({ revalidatePath: () => {} }))
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`NEXT_REDIRECT:${to}`)
  },
}))

const today = todayInTimeZone("America/Sao_Paulo")
const ALL: TransactionFilters = { ...EMPTY_FILTERS(today), period: { kind: "all" } }

const accountValues = (name: string) => ({
  name,
  type: "checking" as const,
  initialBalanceCents: 10000n,
  color: 1,
  icon: "landmark" as const,
  includeInTotal: true,
})
const categoryValues = (name: string) => ({
  name,
  kind: "expense" as const,
  icon: "cart" as const,
  color: 2,
  parentId: null,
  budgetGroup: "essentials" as const,
})
const expense = (accountId: string, categoryId: string, extra: object = {}) =>
  ({
    type: "expense",
    amountCents: 4200n,
    date: today,
    description: "Segredo da Ana",
    notes: "nota privada",
    tags: ["ana"],
    status: "pending",
    categoryId,
    accountId,
    ...extra,
  }) as TransactionInput

/** Ana owns data; Bruno is signed in and tries to reach it. */
async function setup() {
  const ana = await createVerifiedUser("Ana")
  const bruno = await createVerifiedUser("Bruno")
  const anaId = ana.session.user.id
  const brunoId = bruno.session.user.id
  const anaAccount = await createAccount(anaId, accountValues("Conta da Ana"))
  const anaCategory = await createCategory(anaId, categoryValues("Da Ana"))
  const brunoAccount = await createAccount(brunoId, accountValues("Conta do Bruno"))
  const brunoCategory = await createCategory(brunoId, categoryValues("Do Bruno"))
  const [anaTx] = await createTransaction(anaId, expense(anaAccount.id, anaCategory.id))
  current.headers = requestHeaders(bruno.cookie)
  return { anaId, brunoId, anaAccount, anaCategory, brunoAccount, brunoCategory, anaTx: anaTx! }
}

async function anaStillIntact(s: Awaited<ReturnType<typeof setup>>) {
  const [tx] = await getTransaction(s.anaId, s.anaTx.id)
  expect(tx).toMatchObject({
    amountCents: 4200n,
    status: "pending",
    categoryId: s.anaCategory.id,
    accountId: s.anaAccount.id,
    deletedAt: null,
  })
}

describe("transaction isolation (data layer)", () => {
  beforeEach(() => {
    current.headers = new Headers()
  })

  it("never shows another user's transactions, totals or balances", async () => {
    const s = await setup()
    await expect(getTransaction(s.brunoId, s.anaTx.id)).rejects.toThrow(/Não encontramos/)
    expect((await listTransactions(s.brunoId, ALL)).items).toHaveLength(0)
    // Even when filtering by Ana's account and category ids.
    const probe = { ...ALL, accountIds: [s.anaAccount.id], categoryIds: [s.anaCategory.id] }
    expect((await listTransactions(s.brunoId, probe)).items).toHaveLength(0)
    expect((await getTransactionTotals(s.brunoId, ALL)).count).toBe(0)
    expect((await getAccountBalances(s.brunoId, "2199-12-31")).has(s.anaAccount.id)).toBe(false)
    expect(await getBalanceTotals(s.brunoId, "2199-12-31")).toEqual({
      current: 10000n,
      projected: 10000n,
    })
    expect(await getCategoryUsage(s.brunoId)).toEqual({})
    expect(await listDescriptionSuggestions(s.brunoId)).toEqual([])
  })

  it("rejects every write on another user's transactions", async () => {
    const s = await setup()
    const own = expense(s.brunoAccount.id, s.brunoCategory.id)
    await expect(updateTransaction(s.brunoId, s.anaTx.id, own)).rejects.toThrow()
    await expect(deleteTransactions(s.brunoId, [s.anaTx.id])).rejects.toThrow()
    await expect(restoreTransactions(s.brunoId, [s.anaTx.id])).rejects.toThrow()
    await expect(setTransactionsStatus(s.brunoId, [s.anaTx.id], "paid")).rejects.toThrow()
    await expect(
      recategorizeTransactions(s.brunoId, [s.anaTx.id], s.brunoCategory.id),
    ).rejects.toThrow()
    await anaStillIntact(s)
  })

  it("never links a transaction to another user's account or category", async () => {
    const s = await setup()
    await expect(
      createTransaction(s.brunoId, expense(s.anaAccount.id, s.brunoCategory.id)),
    ).rejects.toThrow()
    await expect(
      createTransaction(s.brunoId, expense(s.brunoAccount.id, s.anaCategory.id)),
    ).rejects.toThrow()
    await expect(
      createTransaction(s.brunoId, {
        type: "transfer",
        amountCents: 100n,
        date: today,
        description: "",
        notes: null,
        tags: [],
        status: "paid",
        fromAccountId: s.anaAccount.id,
        toAccountId: s.brunoAccount.id,
      }),
    ).rejects.toThrow()
    const [mine] = await createTransaction(
      s.brunoId,
      expense(s.brunoAccount.id, s.brunoCategory.id),
    )
    await expect(
      updateTransaction(s.brunoId, mine!.id, expense(s.anaAccount.id, s.brunoCategory.id)),
    ).rejects.toThrow()
    await expect(
      recategorizeTransactions(s.brunoId, [mine!.id], s.anaCategory.id),
    ).rejects.toThrow()
    await anaStillIntact(s)
  })

  it("the database itself refuses cross-user references", async () => {
    const s = await setup()
    await expect(
      db.insert(transaction).values({
        userId: s.brunoId,
        type: "expense",
        direction: "out",
        amountCents: 1n,
        date: today,
        reportDate: today,
        categoryId: s.brunoCategory.id,
        accountId: s.anaAccount.id,
      }),
    ).rejects.toThrow()
    await expect(
      db.insert(transaction).values({
        userId: s.brunoId,
        type: "expense",
        direction: "out",
        amountCents: 1n,
        date: today,
        reportDate: today,
        categoryId: s.anaCategory.id,
        accountId: s.brunoAccount.id,
      }),
    ).rejects.toThrow()
    await anaStillIntact(s)
  })
})

describe("transaction isolation (Server Actions)", () => {
  beforeEach(() => {
    current.headers = new Headers()
  })

  it("refuses every action on another user's ids", async () => {
    const s = await setup()
    const own = expense(s.brunoAccount.id, s.brunoCategory.id)
    const results = await Promise.all([
      updateTransactionAction({ id: s.anaTx.id, values: own }),
      deleteTransactionsAction({ ids: [s.anaTx.id] }),
      restoreTransactionsAction({ ids: [s.anaTx.id] }),
      setTransactionsStatusAction({ ids: [s.anaTx.id], status: "paid" }),
      recategorizeTransactionsAction({ ids: [s.anaTx.id], categoryId: s.brunoCategory.id }),
      createTransactionAction(expense(s.anaAccount.id, s.brunoCategory.id)),
      createTransactionAction(expense(s.brunoAccount.id, s.anaCategory.id)),
    ])
    for (const r of results) expect(r.ok).toBe(false)
    await anaStillIntact(s)
  })

  it("lists and loads only the signed-in user's data", async () => {
    const s = await setup()
    const page = await loadTransactionsPageAction({
      params: { conta: s.anaAccount.id, periodo: "tudo" },
      cursor: null,
    })
    expect(page.ok).toBe(true)
    expect(page.ok && page.data.items).toEqual([])
    const form = await getTransactionFormDataAction()
    expect(form.ok).toBe(true)
    if (form.ok) {
      expect(form.data.accounts.map((a) => a.id)).toEqual([s.brunoAccount.id])
      expect(form.data.categories.some((c) => c.id === s.anaCategory.id)).toBe(false)
      expect(form.data.suggestions).toEqual([])
    }
  })

  it("ignores a userId sent by the client", async () => {
    const s = await setup()
    const result = await createTransactionAction({
      ...expense(s.brunoAccount.id, s.brunoCategory.id),
      userId: s.anaId,
    })
    expect(result.ok).toBe(true)
    expect((await listTransactions(s.anaId, ALL)).items).toHaveLength(1)
    expect((await listTransactions(s.brunoId, ALL)).items).toHaveLength(1)
  })

  it("requires a session", async () => {
    await expect(deleteTransactionsAction({ ids: [] })).rejects.toThrow(/NEXT_REDIRECT:\/entrar/)
    await expect(getTransactionFormDataAction()).rejects.toThrow(/NEXT_REDIRECT:\/entrar/)
  })
})
