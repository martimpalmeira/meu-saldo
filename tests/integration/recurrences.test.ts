import { and, asc, eq } from "drizzle-orm"
import { describe, expect, it } from "vitest"
import { addDays, todayInTimeZone } from "@/lib/dates"
import type { TransactionInput } from "@/lib/validators/transactions"
import { createAccount, deleteAccount } from "@/server/data/accounts"
import { createCategory, deleteCategory } from "@/server/data/categories"
import { createCreditCard } from "@/server/data/credit-cards"
import {
  deleteRule,
  endRule,
  generateDueRecurrences,
  listRecurrences,
  setRulePaused,
  syncRecurrences,
  updateRule,
} from "@/server/data/recurrences"
import {
  createTransaction,
  deleteTransactions,
  restoreTransactions,
  setTransactionsStatus,
  updateTransaction,
} from "@/server/data/transactions"
import { db } from "@/server/db"
import { recurringRule, transaction } from "@/server/db/schema"
import { createVerifiedUser } from "./helpers"

const today = todayInTimeZone("America/Sao_Paulo")

async function setup() {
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
    limitCents: 500000n,
    closingDay: 25,
    dueDay: 5,
    defaultPaymentAccountId: bank.id,
    color: 4,
    icon: "creditCard",
  })
  const home = await createCategory(userId, {
    name: "Moradia teste",
    kind: "expense",
    icon: "house",
    color: 2,
    parentId: null,
    budgetGroup: "essentials",
  })
  const salary = await createCategory(userId, {
    name: "Salário teste",
    kind: "income",
    icon: "wallet",
    color: 5,
    parentId: null,
    budgetGroup: null,
  })
  const expense = (
    date: string,
    repeat: Extract<TransactionInput, { type: "expense" }>["repeat"],
    extra: Partial<Extract<TransactionInput, { type: "expense" }>> = {},
  ): TransactionInput => ({
    type: "expense",
    amountCents: 10000n,
    date,
    description: "Aluguel",
    notes: null,
    tags: [],
    status: "paid",
    categoryId: home.id,
    accountId: bank.id,
    creditCardId: null,
    installments: 1,
    repeat,
    ...extra,
  })
  const monthly = {
    frequency: "monthly" as const,
    interval: 1,
    endDate: null,
    autoMarkAsPaid: false,
  }
  return { userId, bank, card, home, salary, expense, monthly }
}

async function occurrences(userId: string, ruleId: string) {
  return db
    .select()
    .from(transaction)
    .where(and(eq(transaction.userId, userId), eq(transaction.recurringRuleId, ruleId)))
    .orderBy(asc(transaction.date))
}

async function ruleOf(ruleId: string) {
  const [rule] = await db.select().from(recurringRule).where(eq(recurringRule.id, ruleId))
  return rule!
}

describe("recurring transactions (spec 6.4)", () => {
  it("acceptance: rent on the 31st works in February and running twice duplicates nothing", async () => {
    const s = await setup()
    const [first] = await createTransaction(s.userId, s.expense("2027-01-31", s.monthly))
    const ruleId = first!.recurringRuleId!
    expect(ruleId).toBeTruthy()
    expect((await ruleOf(ruleId)).nextOccurrenceDate).toBe("2027-02-28")

    expect(await syncRecurrences(s.userId, "2027-03-31")).toBe(2)
    expect(await syncRecurrences(s.userId, "2027-03-31")).toBe(0)
    // Concurrent runs (cron and a page load at the same time) wait for each other.
    await Promise.all([
      syncRecurrences(s.userId, "2027-04-30"),
      syncRecurrences(s.userId, "2027-04-30"),
    ])
    // The cron, twice, in the user's time zone (21:30 in São Paulo on 31/05 is already 01/06 UTC).
    await generateDueRecurrences(new Date("2027-06-01T00:30:00Z"))
    await generateDueRecurrences(new Date("2027-06-01T00:30:00Z"))

    const rows = await occurrences(s.userId, ruleId)
    expect(rows.map((r) => r.date)).toEqual([
      "2027-01-31",
      "2027-02-28",
      "2027-03-31",
      "2027-04-30",
      "2027-05-31",
    ])
    expect(rows.map((r) => r.status)).toEqual(["paid", "pending", "pending", "pending", "pending"])
    expect(rows.every((r) => r.amountCents === 10000n && r.description === "Aluguel")).toBe(true)
    expect((await ruleOf(ruleId)).nextOccurrenceDate).toBe("2027-06-30")
  })

  it("a start date in the past creates what is already due, paid when asked", async () => {
    const s = await setup()
    const rows = await createTransaction(
      s.userId,
      s.expense(addDays(today, -14), {
        frequency: "weekly",
        interval: 1,
        endDate: null,
        autoMarkAsPaid: true,
      }),
    )
    expect(rows.map((r) => r.date)).toEqual([addDays(today, -14), addDays(today, -7), today])
    expect(rows.every((r) => r.status === "paid")).toBe(true)
    expect((await ruleOf(rows[0]!.recurringRuleId!)).nextOccurrenceDate).toBe(addDays(today, 7))
  })

  it("respects the end date and works on the card (each in its invoice)", async () => {
    const s = await setup()
    const [first] = await createTransaction(
      s.userId,
      s.expense(
        "2027-01-10",
        { ...s.monthly, endDate: "2027-03-09" },
        { accountId: null, creditCardId: s.card.id, description: "Streaming" },
      ),
    )
    await syncRecurrences(s.userId, "2027-12-31")
    const rows = await occurrences(s.userId, first!.recurringRuleId!)
    expect(rows.map((r) => [r.date, r.reportDate, r.status])).toEqual([
      ["2027-01-10", "2027-02-05", "paid"],
      ["2027-02-10", "2027-03-05", "paid"],
    ])
    expect(rows.every((r) => r.invoiceId && r.creditCardId === s.card.id)).toBe(true)
    expect((await ruleOf(first!.recurringRuleId!)).nextOccurrenceDate).toBeNull()
  })

  it("edits only this one, this and the next ones, or all the future ones", async () => {
    const s = await setup()
    const [first] = await createTransaction(s.userId, s.expense("2027-01-15", s.monthly))
    const ruleId = first!.recurringRuleId!
    await syncRecurrences(s.userId, "2027-04-15")
    const [jan, feb, mar, apr] = await occurrences(s.userId, ruleId)
    await setTransactionsStatus(s.userId, [feb!.id], "paid")
    const amounts = async () => (await occurrences(s.userId, ruleId)).map((r) => r.amountCents)

    await updateTransaction(
      s.userId,
      mar!.id,
      s.expense(mar!.date, null, { amountCents: 20000n, status: "pending" }),
      "single",
    )
    expect(await amounts()).toEqual([10000n, 10000n, 20000n, 10000n])
    expect((await ruleOf(ruleId)).amountCents).toBe(10000n)

    await updateTransaction(
      s.userId,
      feb!.id,
      s.expense(feb!.date, null, { amountCents: 30000n }),
      "following",
    )
    expect(await amounts()).toEqual([10000n, 30000n, 30000n, 30000n])
    expect((await ruleOf(ruleId)).amountCents).toBe(30000n)

    // "Todas as futuras" from April: April, plus the earlier ones still pending (March).
    await updateTransaction(
      s.userId,
      apr!.id,
      s.expense(apr!.date, null, { amountCents: 40000n, status: "pending" }),
      "all",
    )
    expect(await amounts()).toEqual([10000n, 30000n, 40000n, 40000n])
    await syncRecurrences(s.userId, "2027-05-15")
    expect((await amounts()).at(-1)).toBe(40000n)

    // Moving to a card: the occurrences in scope go to their invoices.
    await updateTransaction(
      s.userId,
      apr!.id,
      s.expense(apr!.date, null, { accountId: null, creditCardId: s.card.id, amountCents: 40000n }),
      "following",
    )
    const moved = await occurrences(s.userId, ruleId)
    expect(moved.slice(3).every((r) => r.creditCardId === s.card.id && r.invoiceId)).toBe(true)
    expect(moved[2]!.accountId).toBe(s.bank.id)
    expect((await ruleOf(ruleId)).creditCardId).toBe(s.card.id)

    await expect(
      updateTransaction(s.userId, jan!.id, s.expense(feb!.date, null), "single"),
    ).rejects.toThrow("Essa recorrência já tem um lançamento nesse dia.")
    await expect(
      updateTransaction(
        s.userId,
        jan!.id,
        s.expense(jan!.date, null, { installments: 2, accountId: null, creditCardId: s.card.id }),
        "single",
      ),
    ).rejects.toThrow(/não dá para mudar o tipo nem parcelar/)
  })

  it("deleting this and the next ones ends the rule; undo reopens it", async () => {
    const s = await setup()
    const [first] = await createTransaction(s.userId, s.expense("2027-01-15", s.monthly))
    const ruleId = first!.recurringRuleId!
    await syncRecurrences(s.userId, "2027-03-15")
    const [, feb] = await occurrences(s.userId, ruleId)

    const deleted = await deleteTransactions(s.userId, [feb!.id], "following")
    expect(deleted).toHaveLength(2)
    expect((await ruleOf(ruleId)).endedOn).toBe(feb!.date)
    expect(await syncRecurrences(s.userId, "2027-08-15")).toBe(0)
    expect((await listRecurrences(s.userId, today)).rules[0]!.state).toBe("ended")

    await restoreTransactions(s.userId, deleted)
    const rule = await ruleOf(ruleId)
    expect(rule.endedOn).toBeNull()
    expect(rule.nextOccurrenceDate).toBe("2027-04-15")
    await syncRecurrences(s.userId, "2027-04-15")
    expect((await occurrences(s.userId, ruleId)).filter((r) => !r.deletedAt)).toHaveLength(4)

    // Deleting just one keeps the rule going and the slot taken (never recreated).
    await deleteTransactions(s.userId, [feb!.id], "single")
    expect((await ruleOf(ruleId)).endedOn).toBeNull()
    await syncRecurrences(s.userId, "2027-05-15")
    expect((await occurrences(s.userId, ruleId)).map((r) => r.date)).toContain("2027-05-15")
  })

  it("undoing the creation removes every occurrence and ends the rule", async () => {
    const s = await setup()
    const rows = await createTransaction(
      s.userId,
      s.expense(addDays(today, -60), { ...s.monthly, frequency: "monthly" }),
    )
    expect(rows.length).toBeGreaterThanOrEqual(2)
    await deleteTransactions(
      s.userId,
      rows.map((r) => r.id),
      "following",
    )
    const rule = await ruleOf(rows[0]!.recurringRuleId!)
    expect(rule.endedOn).toBe(rows[0]!.date)
    expect(rule.nextOccurrenceDate).toBeNull()
  })

  it("pauses, resumes, ends and deletes rules", async () => {
    const s = await setup()
    const [first] = await createTransaction(s.userId, s.expense("2027-01-15", s.monthly))
    const ruleId = first!.recurringRuleId!

    await setRulePaused(s.userId, ruleId, true)
    expect(await syncRecurrences(s.userId, "2027-03-20")).toBe(0)
    expect((await listRecurrences(s.userId, today)).rules[0]!.state).toBe("paused")
    await setRulePaused(s.userId, ruleId, false)
    expect((await ruleOf(ruleId)).nextOccurrenceDate).toBe("2027-02-15")

    await endRule(s.userId, ruleId)
    expect((await ruleOf(ruleId)).endedOn).toBe(addDays(today, 1))
    expect(await syncRecurrences(s.userId, "2027-12-31")).toBe(0)
    await expect(setRulePaused(s.userId, ruleId, true)).rejects.toThrow(/encerrada/)

    await deleteRule(s.userId, ruleId)
    const [kept] = await db.select().from(transaction).where(eq(transaction.id, first!.id))
    expect(kept!.recurringRuleId).toBeNull()
    expect((await listRecurrences(s.userId, today)).rules).toHaveLength(0)
  })

  it("edits the rule: values for the next ones, and a new schedule from the next date", async () => {
    const s = await setup()
    const [first] = await createTransaction(s.userId, s.expense("2027-01-31", s.monthly))
    const ruleId = first!.recurringRuleId!
    const base = {
      id: ruleId,
      amountCents: 12000n,
      description: "Aluguel novo",
      categoryId: s.home.id,
      accountId: s.bank.id,
      creditCardId: null,
      frequency: "monthly" as const,
      interval: 1,
      nextDate: "2027-02-28",
      endDate: null,
      autoMarkAsPaid: true,
    }
    // Same schedule: the 31st anchor is kept (28/02, then 31/03).
    await updateRule(s.userId, base)
    let rule = await ruleOf(ruleId)
    expect([rule.startDate, rule.nextOccurrenceDate, rule.amountCents]).toEqual([
      "2027-01-31",
      "2027-02-28",
      12000n,
    ])
    await syncRecurrences(s.userId, "2027-03-31")
    const rows = await occurrences(s.userId, ruleId)
    expect(rows.map((r) => [r.date, r.amountCents, r.status])).toEqual([
      ["2027-01-31", 10000n, "paid"],
      ["2027-02-28", 12000n, "paid"],
      ["2027-03-31", 12000n, "paid"],
    ])

    // New next date: the schedule moves to the 10th.
    await updateRule(s.userId, { ...base, nextDate: "2027-04-10" })
    rule = await ruleOf(ruleId)
    expect([rule.startDate, rule.nextOccurrenceDate]).toEqual(["2027-04-10", "2027-04-10"])

    await expect(updateRule(s.userId, { ...base, nextDate: addDays(today, -1) })).rejects.toThrow(
      "A próxima data precisa ser hoje ou depois.",
    )
    await expect(
      updateRule(s.userId, { ...base, nextDate: "2027-04-10", categoryId: s.salary.id }),
    ).rejects.toThrow("Escolha uma categoria de despesa.")
  })

  it("lists rules with monthly totals and the next 30 days", async () => {
    const s = await setup()
    await createTransaction(
      s.userId,
      s.expense(addDays(today, 3), s.monthly, { amountCents: 150000n }),
    )
    await createTransaction(
      s.userId,
      s.expense(addDays(today, 1), { ...s.monthly, frequency: "weekly" }, { description: "Feira" }),
    )
    await createTransaction(s.userId, {
      type: "income",
      amountCents: 500000n,
      date: addDays(today, 5),
      description: "Salário",
      notes: null,
      tags: [],
      status: "pending",
      categoryId: s.salary.id,
      accountId: s.bank.id,
      repeat: s.monthly,
    })
    const list = await listRecurrences(s.userId, today)
    expect(list.rules).toHaveLength(3)
    expect(list.monthlyExpenseCents).toBe(150000n + 43333n)
    expect(list.monthlyIncomeCents).toBe(500000n)
    expect(list.rules.find((r) => r.description === "Aluguel")!.label).toMatch(
      /^Todo mês, dia \d+$/,
    )
    // The first occurrences are already transactions (created now); upcoming = after them.
    const feira = list.upcoming.filter((u) => u.description === "Feira")
    expect(feira.map((u) => u.date)).toEqual([8, 15, 22, 29].map((d) => addDays(today, d)))
    expect(list.upcoming.every((u) => u.date > today && u.date <= addDays(today, 30))).toBe(true)
  })

  it("accounts, cards and categories in use by a rule", async () => {
    const s = await setup()
    const other = await createAccount(s.userId, {
      name: "Outra",
      type: "checking",
      initialBalanceCents: 0n,
      color: 1,
      icon: "landmark",
      includeInTotal: true,
    })
    const [first] = await createTransaction(s.userId, s.expense("2027-01-15", s.monthly))
    // The account of the rule's transactions is moved away; the rule still uses it.
    await updateTransaction(
      s.userId,
      first!.id,
      s.expense("2027-01-15", null, { accountId: other.id }),
      "single",
    )
    await expect(deleteAccount(s.userId, s.bank.id)).rejects.toThrow(/usada numa recorrência/)

    const moveTo = await createCategory(s.userId, {
      name: "Casa teste",
      kind: "expense",
      icon: "house",
      color: 3,
      parentId: null,
      budgetGroup: "essentials",
    })
    await deleteCategory(s.userId, s.home.id, moveTo.id)
    expect((await ruleOf(first!.recurringRuleId!)).categoryId).toBe(moveTo.id)
  })
})
