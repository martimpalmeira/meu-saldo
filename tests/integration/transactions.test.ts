import { and, eq } from "drizzle-orm"
import { describe, expect, it } from "vitest"
import { addDays, monthBounds, monthOf, todayInTimeZone } from "@/lib/dates"
import { EMPTY_FILTERS, type TransactionFilters } from "@/lib/transaction-filters"
import type { TransactionInput } from "@/lib/validators/transactions"
import {
  createAccount,
  deleteAccount,
  getTotalBalance,
  setAccountArchived,
} from "@/server/data/accounts"
import {
  createCategory,
  deleteCategory,
  listCategories,
  mergeCategories,
  setCategoryArchived,
} from "@/server/data/categories"
import {
  createTransaction,
  decodeCursor,
  deleteTransactions,
  getAccountBalances,
  getBalanceTotals,
  getCategoryUsage,
  getPeriodSummary,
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
import { createVerifiedUser } from "./helpers"

const today = todayInTimeZone("America/Sao_Paulo")
const { end: monthEnd } = monthBounds(monthOf(today))
const ALL: TransactionFilters = { ...EMPTY_FILTERS(today), period: { kind: "all" } }

const accountValues = (name: string, initialBalanceCents: bigint) => ({
  name,
  type: "checking" as const,
  initialBalanceCents,
  color: 1,
  icon: "landmark" as const,
  includeInTotal: true,
})

async function setup() {
  const { session } = await createVerifiedUser()
  const userId = session.user.id
  const bank = await createAccount(userId, accountValues("Banco", 100000n))
  const wallet = await createAccount(userId, accountValues("Carteira", 5000n))
  const food = await createCategory(userId, {
    name: "Comida",
    kind: "expense",
    icon: "cart",
    color: 2,
    parentId: null,
    budgetGroup: "essentials",
  })
  const market = await createCategory(userId, {
    name: "Feira",
    kind: "expense",
    icon: "cart",
    color: 2,
    parentId: food.id,
    budgetGroup: "essentials",
  })
  const salary = await createCategory(userId, {
    name: "Pagamento",
    kind: "income",
    icon: "banknote",
    color: 9,
    parentId: null,
    budgetGroup: null,
  })
  const expense = (amountCents: bigint, extra: Partial<TransactionInput> = {}): TransactionInput =>
    ({
      type: "expense",
      amountCents,
      date: today,
      description: "",
      notes: null,
      tags: [],
      status: "paid",
      categoryId: food.id,
      accountId: bank.id,
      ...extra,
    }) as TransactionInput
  return { userId, bank, wallet, food, market, salary, expense }
}

describe("balances (spec 6.2), checked by hand", () => {
  it("adds paid movements to the current balance and pending ones to the projection", async () => {
    const s = await setup()
    // Banco starts at 1.000,00 and Carteira at 50,00.
    await createTransaction(s.userId, s.expense(15025n)) // −150,25 paid
    await createTransaction(s.userId, {
      ...s.expense(200000n),
      type: "income",
      categoryId: s.salary.id,
    } as TransactionInput) // +2.000,00 paid
    await createTransaction(s.userId, s.expense(30000n, { status: "pending", date: monthEnd })) // −300 pending this month
    await createTransaction(
      s.userId,
      s.expense(99900n, { status: "pending", date: addDays(monthEnd, 1) }),
    ) // next month: ignored
    await createTransaction(s.userId, {
      type: "transfer",
      amountCents: 50000n,
      date: today,
      description: "Guardar",
      notes: null,
      tags: [],
      status: "paid",
      fromAccountId: s.bank.id,
      toAccountId: s.wallet.id,
    }) // 500 from Banco to Carteira, paid
    await createTransaction(s.userId, {
      type: "transfer",
      amountCents: 1000n,
      date: today,
      description: "",
      notes: null,
      tags: [],
      status: "pending",
      fromAccountId: s.wallet.id,
      toAccountId: s.bank.id,
    }) // 10 from Carteira to Banco, pending

    const balances = await getAccountBalances(s.userId, monthEnd)
    // Banco: 1000 − 150,25 + 2000 − 500 = 2349,75; projected: − 300 + 10 = 2059,75
    expect(balances.get(s.bank.id)).toEqual({ current: 234975n, projected: 205975n })
    // Carteira: 50 + 500 = 550; projected: − 10 = 540
    expect(balances.get(s.wallet.id)).toEqual({ current: 55000n, projected: 54000n })
    expect(await getBalanceTotals(s.userId, monthEnd)).toEqual({
      current: 289975n,
      projected: 259975n,
    })
    expect(await getTotalBalance(s.userId)).toBe(289975n)

    // Transfers are not income nor expense (spec 6.2); pending ones count in the month summary.
    const { start } = monthBounds(monthOf(today))
    const summary = await getPeriodSummary(s.userId, start, monthEnd)
    expect(summary).toEqual({ income: 200000n, expense: 45025n, result: 154975n })
  })

  it("ignores archived accounts in the total and deleted transactions everywhere", async () => {
    const s = await setup()
    const [row] = await createTransaction(s.userId, s.expense(10000n))
    await deleteTransactions(s.userId, [row!.id])
    expect(await getTotalBalance(s.userId)).toBe(105000n)
    await restoreTransactions(s.userId, [row!.id])
    expect(await getTotalBalance(s.userId)).toBe(95000n)
    await setAccountArchived(s.userId, s.wallet.id, true)
    expect(await getTotalBalance(s.userId)).toBe(90000n)
  })
})

describe("transaction rules", () => {
  it("keeps both legs of a transfer in sync", async () => {
    const s = await setup()
    const legs = await createTransaction(s.userId, {
      type: "transfer",
      amountCents: 2000n,
      date: today,
      description: "",
      notes: null,
      tags: [],
      status: "pending",
      fromAccountId: s.bank.id,
      toAccountId: s.wallet.id,
    })
    expect(legs).toHaveLength(2)
    expect(new Set(legs.map((l) => l.direction))).toEqual(new Set(["in", "out"]))
    const outLeg = legs.find((l) => l.direction === "out")!

    await setTransactionsStatus(s.userId, [outLeg.id], "paid")
    const rows = await db
      .select()
      .from(transaction)
      .where(eq(transaction.transferGroupId, outLeg.transferGroupId!))
    expect(rows.every((r) => r.status === "paid")).toBe(true)

    // Swap the accounts and change the amount.
    await updateTransaction(s.userId, outLeg.id, {
      type: "transfer",
      amountCents: 3000n,
      date: today,
      description: "Troco",
      notes: null,
      tags: [],
      status: "paid",
      fromAccountId: s.wallet.id,
      toAccountId: s.bank.id,
    })
    const balances = await getAccountBalances(s.userId, monthEnd)
    expect(balances.get(s.bank.id)?.current).toBe(103000n)
    expect(balances.get(s.wallet.id)?.current).toBe(2000n)

    const deleted = await deleteTransactions(s.userId, [outLeg.id])
    expect(deleted).toHaveLength(2)
    expect((await listTransactions(s.userId, ALL)).items).toHaveLength(0)
  })

  it("changes type, including to and from a transfer", async () => {
    const s = await setup()
    const [row] = await createTransaction(s.userId, s.expense(500n))
    await expect(
      updateTransaction(s.userId, row!.id, {
        ...s.expense(500n),
        type: "income",
      } as TransactionInput),
    ).rejects.toThrow(/categoria de receita/)
    const [income] = await updateTransaction(s.userId, row!.id, {
      ...s.expense(700n),
      type: "income",
      categoryId: s.salary.id,
    } as TransactionInput)
    expect(income).toMatchObject({ id: row!.id, direction: "in", amountCents: 700n })

    const legs = await updateTransaction(s.userId, row!.id, {
      type: "transfer",
      amountCents: 700n,
      date: today,
      description: "",
      notes: null,
      tags: [],
      status: "paid",
      fromAccountId: s.bank.id,
      toAccountId: s.wallet.id,
    })
    expect(legs).toHaveLength(2)
    const back = await updateTransaction(s.userId, legs[0]!.id, s.expense(800n))
    expect(back).toHaveLength(1)
    const all = await listTransactions(s.userId, { ...ALL, accountIds: [s.bank.id, s.wallet.id] })
    expect(all.items.map((i) => i.amountCents)).toEqual([800n])
  })

  it("refuses archived accounts and categories for new rows, but keeps them on edit", async () => {
    const s = await setup()
    const [row] = await createTransaction(s.userId, s.expense(100n))
    await setAccountArchived(s.userId, s.bank.id, true)
    await setCategoryArchived(s.userId, s.food.id, true)
    await expect(createTransaction(s.userId, s.expense(100n))).rejects.toThrow(/arquivada/)
    await expect(
      createTransaction(s.userId, s.expense(100n, { accountId: s.wallet.id })),
    ).rejects.toThrow(/arquivada/)
    await expect(updateTransaction(s.userId, row!.id, s.expense(150n))).resolves.toHaveLength(1)
  })

  it("recategorizes only expenses or only incomes", async () => {
    const s = await setup()
    const [a] = await createTransaction(s.userId, s.expense(100n))
    const [b] = await createTransaction(s.userId, s.expense(200n))
    const [inc] = await createTransaction(s.userId, {
      ...s.expense(300n),
      type: "income",
      categoryId: s.salary.id,
    } as TransactionInput)
    await recategorizeTransactions(s.userId, [a!.id, b!.id], s.market.id)
    expect(await getCategoryUsage(s.userId)).toMatchObject({ [s.market.id]: 2 })
    await expect(recategorizeTransactions(s.userId, [a!.id, inc!.id], s.market.id)).rejects.toThrow(
      /só despesas ou só receitas/,
    )
    await expect(recategorizeTransactions(s.userId, [inc!.id], s.market.id)).rejects.toThrow(
      /categoria de receita/,
    )
  })

  it("purges deleted rows after the undo window", async () => {
    const s = await setup()
    const [old] = await createTransaction(s.userId, s.expense(100n))
    const [recent] = await createTransaction(s.userId, s.expense(200n))
    await deleteTransactions(s.userId, [old!.id])
    await db
      .update(transaction)
      .set({ deletedAt: new Date(Date.now() - 2 * 24 * 3600 * 1000) })
      .where(eq(transaction.id, old!.id))
    await deleteTransactions(s.userId, [recent!.id])
    const remaining = await db
      .select({ id: transaction.id })
      .from(transaction)
      .where(eq(transaction.userId, s.userId))
    expect(remaining.map((r) => r.id)).toEqual([recent!.id])
    await expect(restoreTransactions(s.userId, [old!.id])).rejects.toThrow(/apagado de vez/)
  })
})

describe("list, filters and totals (spec 7.4)", () => {
  it("filters, searches without accents and paginates without repeating rows", async () => {
    const s = await setup()
    const yesterday = addDays(today, -1)
    await createTransaction(
      s.userId,
      s.expense(1000n, { description: "Café da manhã", date: yesterday }),
    )
    await createTransaction(
      s.userId,
      s.expense(2000n, { categoryId: s.market.id, tags: ["Feira"] }),
    )
    await createTransaction(
      s.userId,
      s.expense(3000n, { status: "pending", accountId: s.wallet.id }),
    )
    await createTransaction(s.userId, {
      ...s.expense(50000n),
      type: "income",
      categoryId: s.salary.id,
      description: "Salário",
    } as TransactionInput)
    await createTransaction(s.userId, {
      type: "transfer",
      amountCents: 700n,
      date: today,
      description: "",
      notes: null,
      tags: [],
      status: "paid",
      fromAccountId: s.bank.id,
      toAccountId: s.wallet.id,
    })

    const all = await listTransactions(s.userId, ALL)
    expect(all.items).toHaveLength(5) // the transfer appears once
    const totals = await getTransactionTotals(s.userId, ALL)
    expect(totals).toEqual({ income: 50000n, expense: 6000n, result: 44000n, count: 5 })
    expect(all.dayTotals[today]).toBe(50000n - 5000n)
    expect(all.dayTotals[yesterday]).toBe(-1000n)

    const search = await listTransactions(s.userId, { ...ALL, search: "CAFE" })
    expect(search.items.map((i) => i.description)).toEqual(["Café da manhã"])
    const pct = await listTransactions(s.userId, { ...ALL, search: "%" })
    expect(pct.items).toHaveLength(0)

    const parent = await listTransactions(s.userId, { ...ALL, categoryIds: [s.food.id] })
    expect(parent.items).toHaveLength(3) // includes the subcategory
    expect((await listTransactions(s.userId, { ...ALL, tag: "feira" })).items).toHaveLength(1)
    expect((await listTransactions(s.userId, { ...ALL, status: "pending" })).items).toHaveLength(1)
    expect((await listTransactions(s.userId, { ...ALL, type: "income" })).items).toHaveLength(1)
    const range = await listTransactions(s.userId, { ...ALL, minCents: 1500n, maxCents: 3000n })
    expect(range.items.map((i) => i.amountCents).sort()).toEqual([2000n, 3000n])
    const yesterdayOnly = await listTransactions(s.userId, {
      ...ALL,
      period: { kind: "range", from: yesterday, to: yesterday },
    })
    expect(yesterdayOnly.items).toHaveLength(1)

    // By account, the transfer shows the leg of that account (money in for Carteira).
    const wallet = await listTransactions(s.userId, { ...ALL, accountIds: [s.wallet.id] })
    const leg = wallet.items.find((i) => i.type === "transfer")
    expect(leg).toMatchObject({ direction: "in", counterpartAccountName: "Banco" })
    expect(wallet.dayTotals[today]).toBe(-3000n + 700n)

    // Pagination: 2 per page, no repeats, no gaps.
    const seen: string[] = []
    let cursor = null
    for (let i = 0; i < 5; i++) {
      const page = await listTransactions(s.userId, ALL, { cursor, limit: 2 })
      seen.push(...page.items.map((x) => x.id))
      if (!page.nextCursor) break
      cursor = decodeCursor(page.nextCursor)
    }
    expect(seen).toHaveLength(5)
    expect(new Set(seen).size).toBe(5)
  })

  it("suggests the category used last time for a description", async () => {
    const s = await setup()
    await createTransaction(
      s.userId,
      s.expense(100n, { description: "Hortifruti", date: addDays(today, -3) }),
    )
    await createTransaction(
      s.userId,
      s.expense(100n, { description: "hortifruti", categoryId: s.market.id }),
    )
    const suggestions = await listDescriptionSuggestions(s.userId)
    const match = suggestions.filter((x) => x.description.toLowerCase() === "hortifruti")
    expect(match).toHaveLength(1)
    expect(match[0]!.categoryId).toBe(s.market.id)
  })
})

describe("categories and accounts with transactions", () => {
  it("requires a destination to delete a used category and moves the transactions", async () => {
    const s = await setup()
    const other = await createCategory(s.userId, {
      name: "Mercado novo",
      kind: "expense",
      icon: "cart",
      color: 3,
      parentId: null,
      budgetGroup: "essentials",
    })
    await createTransaction(s.userId, s.expense(100n, { categoryId: s.market.id }))
    await expect(deleteCategory(s.userId, s.food.id)).rejects.toThrow(/Escolha para qual categoria/)
    await expect(deleteCategory(s.userId, s.food.id, s.market.id)).rejects.toThrow(
      /não vai ser excluída/,
    )
    await expect(deleteCategory(s.userId, s.food.id, s.salary.id)).rejects.toThrow(/mesmo tipo/)
    await deleteCategory(s.userId, s.food.id, other.id)
    expect(await getCategoryUsage(s.userId)).toEqual({ [other.id]: 1 })
    expect((await listCategories(s.userId)).some((c) => c.id === s.market.id)).toBe(false)
  })

  it("merging moves the transactions too", async () => {
    const s = await setup()
    const target = await createCategory(s.userId, {
      name: "Destino",
      kind: "expense",
      icon: "cart",
      color: 3,
      parentId: null,
      budgetGroup: "essentials",
    })
    await createTransaction(s.userId, s.expense(100n))
    await createTransaction(s.userId, s.expense(100n, { categoryId: s.market.id }))
    await mergeCategories(s.userId, s.food.id, target.id)
    const usage = await getCategoryUsage(s.userId)
    expect(usage[target.id]).toBe(1)
    expect(usage[s.market.id]).toBe(1) // moved under the target with its transaction
  })

  it("deleting a category with only deleted transactions purges them", async () => {
    const s = await setup()
    const [row] = await createTransaction(s.userId, s.expense(100n, { categoryId: s.market.id }))
    await deleteTransactions(s.userId, [row!.id])
    await deleteCategory(s.userId, s.food.id)
    const rows = await db
      .select()
      .from(transaction)
      .where(and(eq(transaction.userId, s.userId)))
    expect(rows).toHaveLength(0)
  })

  it("only archives accounts that have transactions", async () => {
    const s = await setup()
    const [row] = await createTransaction(s.userId, {
      type: "transfer",
      amountCents: 100n,
      date: today,
      description: "",
      notes: null,
      tags: [],
      status: "paid",
      fromAccountId: s.bank.id,
      toAccountId: s.wallet.id,
    })
    await expect(deleteAccount(s.userId, s.wallet.id)).rejects.toThrow(/use Arquivar/)
    await deleteTransactions(s.userId, [row!.id])
    await deleteAccount(s.userId, s.wallet.id)
    const rows = await db.select().from(transaction).where(eq(transaction.userId, s.userId))
    expect(rows).toHaveLength(0)
  })
})
