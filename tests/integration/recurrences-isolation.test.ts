import { eq } from "drizzle-orm"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { todayInTimeZone } from "@/lib/dates"
import {
  deleteRecurrenceAction,
  endRecurrenceAction,
  setRecurrencePausedAction,
  updateRecurrenceAction,
} from "@/server/actions/recurrences"
import { createAccount } from "@/server/data/accounts"
import { createCategory } from "@/server/data/categories"
import {
  deleteRule,
  endRule,
  listRecurrences,
  setRulePaused,
  syncRecurrences,
  updateRule,
} from "@/server/data/recurrences"
import { createTransaction } from "@/server/data/transactions"
import { db } from "@/server/db"
import { recurringRule, transaction } from "@/server/db/schema"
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

/** Ana has a monthly rent; Bruno is signed in and tries to reach it. */
async function setup() {
  const ana = await createVerifiedUser("Ana")
  const bruno = await createVerifiedUser("Bruno")
  const anaId = ana.session.user.id
  const brunoId = bruno.session.user.id
  const account = (userId: string) =>
    createAccount(userId, {
      name: "Conta",
      type: "checking",
      initialBalanceCents: 0n,
      color: 1,
      icon: "landmark",
      includeInTotal: true,
    })
  const category = (userId: string) =>
    createCategory(userId, {
      name: "Moradia isolamento",
      kind: "expense",
      icon: "house",
      color: 2,
      parentId: null,
      budgetGroup: "essentials",
    })
  const [anaAccount, brunoAccount, anaCategory, brunoCategory] = await Promise.all([
    account(anaId),
    account(brunoId),
    category(anaId),
    category(brunoId),
  ])
  const [rent] = await createTransaction(anaId, {
    type: "expense",
    amountCents: 150000n,
    date: "2027-01-10",
    description: "Aluguel da Ana",
    notes: null,
    tags: [],
    status: "pending",
    categoryId: anaCategory.id,
    accountId: anaAccount.id,
    creditCardId: null,
    installments: 1,
    repeat: { frequency: "monthly", interval: 1, endDate: null, autoMarkAsPaid: false },
  })
  const ruleId = rent!.recurringRuleId!
  current.headers = requestHeaders(bruno.cookie)
  const ruleValues = {
    id: ruleId,
    amountCents: 1n,
    description: "Hackeado",
    categoryId: brunoCategory.id,
    accountId: brunoAccount.id,
    creditCardId: null,
    frequency: "monthly" as const,
    interval: 1,
    nextDate: "2027-02-10",
    endDate: null,
    autoMarkAsPaid: false,
  }
  return {
    anaId,
    brunoId,
    anaAccount,
    anaCategory,
    brunoAccount,
    brunoCategory,
    ruleId,
    ruleValues,
  }
}

async function anaIntact(s: Awaited<ReturnType<typeof setup>>) {
  const [rule] = await db.select().from(recurringRule).where(eq(recurringRule.id, s.ruleId))
  expect(rule).toMatchObject({
    userId: s.anaId,
    description: "Aluguel da Ana",
    amountCents: 150000n,
    active: true,
    endedOn: null,
    nextOccurrenceDate: "2027-02-10",
  })
}

describe("recurrence isolation (data layer)", () => {
  beforeEach(() => {
    current.headers = new Headers()
  })

  it("never lists nor generates another user's rules", async () => {
    const s = await setup()
    expect((await listRecurrences(s.brunoId, today)).rules).toEqual([])
    expect(await syncRecurrences(s.brunoId, "2027-12-31")).toBe(0)
    await anaIntact(s)
  })

  it("rejects every change to another user's rule", async () => {
    const s = await setup()
    await expect(updateRule(s.brunoId, s.ruleValues)).rejects.toThrow()
    await expect(setRulePaused(s.brunoId, s.ruleId, true)).rejects.toThrow()
    await expect(endRule(s.brunoId, s.ruleId)).rejects.toThrow()
    await expect(deleteRule(s.brunoId, s.ruleId)).rejects.toThrow()
    // Ana cannot point her rule to Bruno's account or category either.
    await expect(
      updateRule(s.anaId, { ...s.ruleValues, description: "x", categoryId: s.anaCategory.id }),
    ).rejects.toThrow()
    await expect(
      updateRule(s.anaId, { ...s.ruleValues, accountId: s.anaAccount.id }),
    ).rejects.toThrow()
    await anaIntact(s)
  })

  it("the database refuses rules and occurrences across users", async () => {
    const s = await setup()
    await expect(
      db.insert(recurringRule).values({
        userId: s.brunoId,
        type: "expense",
        amountCents: 1n,
        categoryId: s.anaCategory.id,
        accountId: s.brunoAccount.id,
        frequency: "monthly",
        startDate: "2027-01-01",
      }),
    ).rejects.toThrow()
    await expect(
      db.insert(transaction).values({
        userId: s.brunoId,
        type: "expense",
        direction: "out",
        amountCents: 1n,
        date: "2027-05-05",
        reportDate: "2027-05-05",
        categoryId: s.brunoCategory.id,
        accountId: s.brunoAccount.id,
        recurringRuleId: s.ruleId,
      }),
    ).rejects.toThrow()
    await anaIntact(s)
  })
})

describe("recurrence isolation (Server Actions)", () => {
  beforeEach(() => {
    current.headers = new Headers()
  })

  it("refuses every action on another user's rule", async () => {
    const s = await setup()
    const results = await Promise.all([
      updateRecurrenceAction(s.ruleValues),
      setRecurrencePausedAction({ id: s.ruleId, paused: true }),
      endRecurrenceAction({ id: s.ruleId }),
      deleteRecurrenceAction({ id: s.ruleId }),
    ])
    for (const r of results) expect(r.ok).toBe(false)
    await anaIntact(s)
  })

  it("requires a session", async () => {
    await expect(endRecurrenceAction({ id: "x" })).rejects.toThrow(/NEXT_REDIRECT:\/entrar/)
  })
})
