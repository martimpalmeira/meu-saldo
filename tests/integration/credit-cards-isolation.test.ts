import { eq } from "drizzle-orm"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { todayInTimeZone } from "@/lib/dates"
import { invoiceForPurchase } from "@/lib/invoice"
import type { TransactionInput } from "@/lib/validators/transactions"
import {
  deleteCreditCardAction,
  payInvoiceAction,
  setCreditCardArchivedAction,
  updateCreditCardAction,
} from "@/server/actions/credit-cards"
import { createTransactionAction } from "@/server/actions/transactions"
import { createAccount } from "@/server/data/accounts"
import { createCategory } from "@/server/data/categories"
import {
  createCreditCard,
  deleteCreditCard,
  getCardOverviews,
  getCreditCard,
  getInvoiceView,
  payInvoice,
  setCreditCardArchived,
  updateCreditCard,
} from "@/server/data/credit-cards"
import { createTransaction } from "@/server/data/transactions"
import { db } from "@/server/db"
import { cardInvoice, transaction } from "@/server/db/schema"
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
const cardValues = (name: string, defaultPaymentAccountId: string | null) => ({
  name,
  limitCents: 100000n,
  closingDay: 10,
  dueDay: 20,
  defaultPaymentAccountId,
  color: 3,
  icon: "creditCard" as const,
})

/** Ana has a card with a purchase; Bruno is signed in and tries to reach it. */
async function setup() {
  const ana = await createVerifiedUser("Ana")
  const bruno = await createVerifiedUser("Bruno")
  const anaId = ana.session.user.id
  const brunoId = bruno.session.user.id
  const account = (userId: string) =>
    createAccount(userId, {
      name: "Conta",
      type: "checking",
      initialBalanceCents: 100000n,
      color: 1,
      icon: "landmark",
      includeInTotal: true,
    })
  const category = (userId: string) =>
    createCategory(userId, {
      name: "Teste isolamento",
      kind: "expense",
      icon: "cart",
      color: 2,
      parentId: null,
      budgetGroup: "lifestyle",
    })
  const [anaAccount, brunoAccount, anaCategory, brunoCategory] = await Promise.all([
    account(anaId),
    account(brunoId),
    category(anaId),
    category(brunoId),
  ])
  const anaCard = await createCreditCard(anaId, cardValues("Cartão da Ana", anaAccount.id))
  const brunoCard = await createCreditCard(brunoId, cardValues("Cartão do Bruno", null))
  const purchase = (userId: string, cardId: string, categoryId: string) =>
    ({
      type: "expense",
      amountCents: 5000n,
      date: today,
      description: "",
      notes: null,
      tags: [],
      status: "paid",
      categoryId,
      accountId: null,
      creditCardId: cardId,
      installments: 2,
      repeat: null,
    }) as TransactionInput
  const [anaPurchase] = await createTransaction(anaId, purchase(anaId, anaCard.id, anaCategory.id))
  const month = invoiceForPurchase(anaCard, today).referenceMonth
  current.headers = requestHeaders(bruno.cookie)
  return {
    anaId,
    brunoId,
    anaAccount,
    brunoAccount,
    anaCard,
    brunoCard,
    anaCategory,
    brunoCategory,
    anaPurchase: anaPurchase!,
    month,
    purchase,
  }
}

async function anaIntact(s: Awaited<ReturnType<typeof setup>>) {
  expect(await getCreditCard(s.anaId, s.anaCard.id)).toMatchObject({
    name: "Cartão da Ana",
    archivedAt: null,
  })
  const view = await getInvoiceView(s.anaId, s.anaCard.id, s.month, today)
  expect(view!.invoice).toMatchObject({ totalCents: 2500n, paidCents: 0n })
}

describe("card isolation (data layer)", () => {
  beforeEach(() => {
    current.headers = new Headers()
  })

  it("never shows another user's cards or invoices", async () => {
    const s = await setup()
    expect(await getCreditCard(s.brunoId, s.anaCard.id)).toBeNull()
    expect(await getInvoiceView(s.brunoId, s.anaCard.id, s.month, today)).toBeNull()
    const overviews = await getCardOverviews(s.brunoId, today)
    expect(overviews.map((o) => o.card.id)).toEqual([s.brunoCard.id])
    expect(overviews[0]!.usedCents).toBe(0n)
  })

  it("rejects writes and payments on another user's card", async () => {
    const s = await setup()
    await expect(updateCreditCard(s.brunoId, s.anaCard.id, cardValues("x", null))).rejects.toThrow()
    await expect(setCreditCardArchived(s.brunoId, s.anaCard.id, true)).rejects.toThrow()
    await expect(deleteCreditCard(s.brunoId, s.anaCard.id)).rejects.toThrow()
    // Paying Ana's invoice, with Bruno's account or with Ana's.
    for (const accountId of [s.brunoAccount.id, s.anaAccount.id]) {
      await expect(
        payInvoice(s.brunoId, {
          cardId: s.anaCard.id,
          referenceMonth: s.month,
          accountId,
          amountCents: 100n,
          date: today,
        }),
      ).rejects.toThrow()
    }
    // Paying his own card from Ana's account.
    await createTransaction(s.brunoId, s.purchase(s.brunoId, s.brunoCard.id, s.brunoCategory.id))
    await expect(
      payInvoice(s.brunoId, {
        cardId: s.brunoCard.id,
        referenceMonth: s.month,
        accountId: s.anaAccount.id,
        amountCents: 100n,
        date: today,
      }),
    ).rejects.toThrow()
    await anaIntact(s)
  })

  it("never buys on another user's card nor links his card to her account", async () => {
    const s = await setup()
    await expect(
      createTransaction(s.brunoId, s.purchase(s.brunoId, s.anaCard.id, s.brunoCategory.id)),
    ).rejects.toThrow()
    await expect(
      createCreditCard(s.brunoId, cardValues("Intruso", s.anaAccount.id)),
    ).rejects.toThrow()
    await expect(
      updateCreditCard(s.brunoId, s.brunoCard.id, cardValues("Do Bruno", s.anaAccount.id)),
    ).rejects.toThrow()
    await anaIntact(s)
  })

  it("the database refuses rows pointing at another user's invoice", async () => {
    const s = await setup()
    const [anaInvoice] = await db
      .select()
      .from(cardInvoice)
      .where(eq(cardInvoice.id, s.anaPurchase.invoiceId!))
    // Bruno's row on his own card, pointing at Ana's invoice.
    await expect(
      db.insert(transaction).values({
        userId: s.brunoId,
        type: "expense",
        direction: "out",
        amountCents: 1n,
        date: today,
        reportDate: today,
        categoryId: s.brunoCategory.id,
        creditCardId: s.brunoCard.id,
        invoiceId: anaInvoice!.id,
      }),
    ).rejects.toThrow()
    // An invoice for Ana's card owned by Bruno.
    await expect(
      db.insert(cardInvoice).values({
        userId: s.brunoId,
        creditCardId: s.anaCard.id,
        referenceMonth: "2030-01",
        closingDate: "2029-12-10",
        dueDate: "2029-12-20",
      }),
    ).rejects.toThrow()
    await anaIntact(s)
  })
})

describe("card isolation (Server Actions)", () => {
  beforeEach(() => {
    current.headers = new Headers()
  })

  it("refuses every action on another user's card", async () => {
    const s = await setup()
    const results = await Promise.all([
      updateCreditCardAction({ ...cardValues("Hackeado", null), id: s.anaCard.id }),
      setCreditCardArchivedAction({ id: s.anaCard.id, archived: true }),
      deleteCreditCardAction({ id: s.anaCard.id }),
      payInvoiceAction({
        cardId: s.anaCard.id,
        referenceMonth: s.month,
        accountId: s.brunoAccount.id,
        amountCents: 100n,
        date: today,
      }),
      createTransactionAction(s.purchase(s.brunoId, s.anaCard.id, s.brunoCategory.id)),
    ])
    for (const r of results) expect(r.ok).toBe(false)
    await anaIntact(s)
  })

  it("requires a session", async () => {
    await expect(deleteCreditCardAction({ id: "x" })).rejects.toThrow(/NEXT_REDIRECT:\/entrar/)
  })
})
