import { and, eq } from "drizzle-orm"
import { describe, expect, it } from "vitest"
import { todayInTimeZone } from "@/lib/dates"
import { invoiceForPurchase } from "@/lib/invoice"
import { EMPTY_FILTERS } from "@/lib/transaction-filters"
import type { TransactionInput } from "@/lib/validators/transactions"
import { createAccount } from "@/server/data/accounts"
import { createCategory } from "@/server/data/categories"
import {
  closeDueInvoices,
  createCreditCard,
  deleteCreditCard,
  getCardOverviews,
  getInvoiceView,
  payInvoice,
  updateCreditCard,
} from "@/server/data/credit-cards"
import {
  createTransaction,
  deleteTransactions,
  getAccountBalances,
  getPeriodSummary,
  listTransactions,
  restoreTransactions,
  updateTransaction,
} from "@/server/data/transactions"
import { db } from "@/server/db"
import { cardInvoice, transaction } from "@/server/db/schema"
import { createVerifiedUser } from "./helpers"

const today = todayInTimeZone("America/Sao_Paulo")
const FAR = "2199-12-31"

async function setup(closingDay = 25, dueDay = 5) {
  const { session } = await createVerifiedUser()
  const userId = session.user.id
  const bank = await createAccount(userId, {
    name: "Banco",
    type: "checking",
    initialBalanceCents: 100000n,
    color: 1,
    icon: "landmark",
    includeInTotal: true,
  })
  const card = await createCreditCard(userId, {
    name: "Roxinho",
    limitCents: 50000n,
    closingDay,
    dueDay,
    defaultPaymentAccountId: bank.id,
    color: 4,
    icon: "creditCard",
  })
  const food = await createCategory(userId, {
    name: "Casa",
    kind: "expense",
    icon: "cart",
    color: 2,
    parentId: null,
    budgetGroup: "essentials",
  })
  const purchase = (amountCents: bigint, date: string, installments = 1, extra = {}) =>
    ({
      type: "expense",
      amountCents,
      date,
      description: "Geladeira",
      notes: null,
      tags: [],
      status: "paid",
      categoryId: food.id,
      accountId: null,
      creditCardId: card.id,
      installments,
      repeat: null,
      ...extra,
    }) as TransactionInput
  return { userId, bank, card, food, purchase }
}

async function invoiceMonths(userId: string) {
  const rows = await db
    .select({
      id: transaction.id,
      invoiceId: transaction.invoiceId,
      n: transaction.installmentNumber,
    })
    .from(transaction)
    .where(eq(transaction.userId, userId))
  return rows
}

describe("card purchases and installments (spec 6.3)", () => {
  it("acceptance: R$ 100 in 3x on the closing day lands in the next 3 invoices", async () => {
    const s = await setup(25, 5)
    const rows = await createTransaction(s.userId, s.purchase(10000n, "2027-03-25", 3))
    expect(rows.map((r) => r.amountCents)).toEqual([3334n, 3333n, 3333n])
    expect(rows.map((r) => r.installmentNumber)).toEqual([1, 2, 3])
    expect(rows.map((r) => r.date)).toEqual(["2027-03-25", "2027-04-25", "2027-05-25"])
    expect(rows.map((r) => r.reportDate)).toEqual(["2027-05-05", "2027-06-05", "2027-07-05"])
    const invoices = await db.select().from(cardInvoice).where(eq(cardInvoice.userId, s.userId))
    expect(invoices.map((i) => [i.referenceMonth, i.closingDate]).sort()).toEqual([
      ["2027-05", "2027-04-25"],
      ["2027-06", "2027-05-25"],
      ["2027-07", "2027-06-25"],
    ])
    // A card purchase does not touch any account until the invoice is paid.
    expect((await getAccountBalances(s.userId, FAR)).get(s.bank.id)?.current).toBe(100000n)
    // Reports use the due date.
    expect((await getPeriodSummary(s.userId, "2027-05-01", "2027-05-31")).expense).toBe(3334n)
    expect((await getPeriodSummary(s.userId, "2027-03-01", "2027-03-31")).expense).toBe(0n)
  })

  it("available limit discounts every unpaid installment", async () => {
    const s = await setup()
    await createTransaction(s.userId, s.purchase(30000n, today, 3))
    await createTransaction(s.userId, s.purchase(5000n, today))
    const [overview] = await getCardOverviews(s.userId, today)
    expect(overview!.usedCents).toBe(35000n)
    expect(overview!.availableCents).toBe(15000n)
    expect(overview!.current.totalCents).toBe(15000n) // 1st installment + one-off
    expect(overview!.current.referenceMonth).toBe(invoiceForPurchase(s.card, today).referenceMonth)
  })

  it("edits and deletes installments by scope", async () => {
    const s = await setup()
    const rows = await createTransaction(s.userId, s.purchase(9000n, "2027-01-10", 3))
    const [first, second, third] = rows
    await updateTransaction(
      s.userId,
      second!.id,
      { ...s.purchase(2500n, "2027-02-10"), description: "Geladeira nova" } as TransactionInput,
      "following",
    )
    const after = await db.select().from(transaction).where(eq(transaction.userId, s.userId))
    const byId = new Map(after.map((r) => [r.id, r]))
    expect(byId.get(first!.id)).toMatchObject({ amountCents: 3000n, description: "Geladeira" })
    expect(byId.get(second!.id)).toMatchObject({
      amountCents: 2500n,
      description: "Geladeira nova",
    })
    expect(byId.get(third!.id)).toMatchObject({ amountCents: 2500n, description: "Geladeira nova" })

    await expect(
      updateTransaction(s.userId, first!.id, {
        ...s.purchase(3000n, "2027-01-10"),
        creditCardId: null,
        accountId: s.bank.id,
      } as TransactionInput),
    ).rejects.toThrow(/compra parcelada/)

    const deleted = await deleteTransactions(s.userId, [second!.id], "following")
    expect(new Set(deleted)).toEqual(new Set([second!.id, third!.id]))
    await restoreTransactions(s.userId, deleted)
    const all = await deleteTransactions(s.userId, [third!.id], "all")
    expect(all).toHaveLength(3)
    expect(await invoiceMonths(s.userId)).toHaveLength(3) // soft-deleted, still restorable
  })

  it("moves a one-off purchase between account and card", async () => {
    const s = await setup()
    const [row] = await createTransaction(s.userId, s.purchase(1000n, today))
    const [moved] = await updateTransaction(s.userId, row!.id, {
      ...s.purchase(1000n, today),
      creditCardId: null,
      accountId: s.bank.id,
    } as TransactionInput)
    expect(moved).toMatchObject({ accountId: s.bank.id, creditCardId: null, invoiceId: null })
    expect((await getAccountBalances(s.userId, FAR)).get(s.bank.id)?.current).toBe(99000n)
    const [back] = await updateTransaction(s.userId, moved!.id, s.purchase(1000n, today, 2))
    expect(back).toMatchObject({ creditCardId: s.card.id, installmentTotal: 2 })
  })
})

describe("paying invoices (spec 6.3)", () => {
  it("acceptance: paying reduces the chosen account; partial payments add up", async () => {
    const s = await setup(25, 5)
    await createTransaction(s.userId, s.purchase(10000n, "2027-03-25", 3))
    const month = "2027-05"
    await expect(
      payInvoice(s.userId, {
        cardId: s.card.id,
        referenceMonth: month,
        accountId: s.bank.id,
        amountCents: 4000n,
        date: "2027-05-05",
      }),
    ).rejects.toThrow(/maior do que falta pagar/)

    const ids = await payInvoice(s.userId, {
      cardId: s.card.id,
      referenceMonth: month,
      accountId: s.bank.id,
      amountCents: 2000n,
      date: "2027-05-04",
    })
    expect(ids).toHaveLength(2)
    let view = await getInvoiceView(s.userId, s.card.id, month, "2027-05-04")
    expect(view!.invoice).toMatchObject({
      totalCents: 3334n,
      paidCents: 2000n,
      remainingCents: 1334n,
      status: "closed",
    })
    expect((await getAccountBalances(s.userId, FAR)).get(s.bank.id)?.current).toBe(98000n)

    await payInvoice(s.userId, {
      cardId: s.card.id,
      referenceMonth: month,
      accountId: s.bank.id,
      amountCents: 1334n,
      date: "2027-05-05",
    })
    view = await getInvoiceView(s.userId, s.card.id, month, "2027-05-05")
    expect(view!.invoice.status).toBe("paid")
    expect(view!.items.filter((i) => i.type === "transfer")).toHaveLength(2)
    const [stored] = await db
      .select()
      .from(cardInvoice)
      .where(and(eq(cardInvoice.userId, s.userId), eq(cardInvoice.referenceMonth, month)))
    expect(stored).toMatchObject({ status: "paid" })
    expect(stored!.paidAt).not.toBeNull()
    await expect(
      payInvoice(s.userId, {
        cardId: s.card.id,
        referenceMonth: month,
        accountId: s.bank.id,
        amountCents: 1n,
        date: "2027-05-05",
      }),
    ).rejects.toThrow(/já está paga/)

    // Payments are transfers: not an expense; the purchase is the expense.
    expect((await getPeriodSummary(s.userId, "2027-05-01", "2027-05-31")).expense).toBe(3334n)
    expect((await getAccountBalances(s.userId, FAR)).get(s.bank.id)?.current).toBe(96666n)

    // Deleting a payment reopens the debt; payments cannot be edited.
    const paymentOut = view!.items.find((i) => i.type === "transfer")!
    await expect(
      updateTransaction(s.userId, paymentOut.id, {
        type: "transfer",
        amountCents: 1n,
        date: "2027-05-05",
        description: "",
        notes: null,
        tags: [],
        status: "paid",
        fromAccountId: s.bank.id,
        toAccountId: s.bank.id,
      }),
    ).rejects.toThrow(/pagamento de fatura/)
    await deleteTransactions(s.userId, [paymentOut.id])
    view = await getInvoiceView(s.userId, s.card.id, month, "2027-05-05")
    expect(view!.invoice.status).not.toBe("paid")
  })

  it("lists the payment once, and on the card filter", async () => {
    const s = await setup()
    const [p] = await createTransaction(s.userId, s.purchase(1000n, today))
    const invoice = await db.select().from(cardInvoice).where(eq(cardInvoice.id, p!.invoiceId!))
    await payInvoice(s.userId, {
      cardId: s.card.id,
      referenceMonth: invoice[0]!.referenceMonth,
      accountId: s.bank.id,
      amountCents: 1000n,
      date: today,
    })
    const all = { ...EMPTY_FILTERS(today), period: { kind: "all" as const } }
    const list = await listTransactions(s.userId, all)
    expect(list.items).toHaveLength(2)
    const payment = list.items.find((i) => i.type === "transfer")!
    expect(payment).toMatchObject({ accountName: "Banco", counterpartCardName: "Roxinho" })
    const byCard = await listTransactions(s.userId, { ...all, cardIds: [s.card.id] })
    expect(byCard.items.map((i) => i.direction).sort()).toEqual(["in", "out"])
    expect(byCard.items.find((i) => i.type === "expense")?.creditCardName).toBe("Roxinho")
  })
})

describe("card lifecycle and cron", () => {
  it("only deletes cards without live transactions", async () => {
    const s = await setup()
    const [row] = await createTransaction(s.userId, s.purchase(1000n, today))
    await expect(deleteCreditCard(s.userId, s.card.id)).rejects.toThrow(/use Arquivar/)
    await deleteTransactions(s.userId, [row!.id])
    await deleteCreditCard(s.userId, s.card.id)
    expect(await invoiceMonths(s.userId)).toHaveLength(0)
  })

  it("new closing days only apply to new invoices", async () => {
    const s = await setup(25, 5)
    await createTransaction(s.userId, s.purchase(1000n, "2027-03-10"))
    await updateCreditCard(s.userId, s.card.id, {
      name: "Roxinho",
      limitCents: 50000n,
      closingDay: 10,
      dueDay: 20,
      defaultPaymentAccountId: s.bank.id,
      color: 4,
      icon: "creditCard",
    })
    const [old] = await db.select().from(cardInvoice).where(eq(cardInvoice.userId, s.userId))
    expect(old).toMatchObject({ referenceMonth: "2027-04", closingDate: "2027-03-25" })
  })

  it("closes invoices on their closing date in the user's time zone, idempotently", async () => {
    const s = await setup()
    const [row] = await createTransaction(s.userId, s.purchase(1000n, today))
    const [inv] = await db.select().from(cardInvoice).where(eq(cardInvoice.id, row!.invoiceId!))
    expect(inv!.status).toBe("open")
    // 03:00 UTC on the closing date is still the day before in São Paulo.
    const closing = new Date(`${inv!.closingDate}T02:00:00Z`)
    await closeDueInvoices(closing)
    const [still] = await db.select().from(cardInvoice).where(eq(cardInvoice.id, inv!.id))
    expect(still!.status).toBe("open")
    const later = new Date(`${inv!.closingDate}T12:00:00Z`)
    expect(await closeDueInvoices(later)).toBeGreaterThanOrEqual(1)
    expect(await closeDueInvoices(later)).toBe(0)
    const [closed] = await db.select().from(cardInvoice).where(eq(cardInvoice.id, inv!.id))
    expect(closed!.status).toBe("closed")
  })
})
