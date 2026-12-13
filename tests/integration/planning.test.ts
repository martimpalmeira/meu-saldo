import { and, eq } from "drizzle-orm"
import { describe, expect, it } from "vitest"
import { addDays, addMonths, monthOf, todayInTimeZone } from "@/lib/dates"
import { invoiceForPurchase } from "@/lib/invoice"
import type { TransactionInput } from "@/lib/validators/transactions"
import { createAccount, deleteAccount } from "@/server/data/accounts"
import {
  checkBudgetAlerts,
  checkBudgetAlertsAfterChange,
  copyPreviousBudgets,
  getBudgetMonth,
  setBudget,
  suggestBudgets,
} from "@/server/data/budgets"
import { createCategory, mergeCategories, updateCategory } from "@/server/data/categories"
import { createCreditCard, payInvoice } from "@/server/data/credit-cards"
import {
  addContribution,
  createGoal,
  deleteContribution,
  listContributions,
  listGoals,
  setGoalArchived,
  updateGoal,
} from "@/server/data/goals"
import {
  checkInvoiceDueAlerts,
  countUnread,
  listNotifications,
  markNotificationsRead,
} from "@/server/data/notifications"
import {
  createTransaction,
  deleteTransactions,
  restoreTransactions,
} from "@/server/data/transactions"
import { db } from "@/server/db"
import { budget, notification } from "@/server/db/schema"
import { createVerifiedUser } from "./helpers"

const today = todayInTimeZone("America/Sao_Paulo")
const month = monthOf(today)

async function setup() {
  const { session } = await createVerifiedUser()
  const userId = session.user.id
  const bank = await createAccount(userId, {
    name: "Banco",
    type: "checking",
    initialBalanceCents: 1000000n,
    color: 1,
    icon: "landmark",
    includeInTotal: true,
  })
  const food = await createCategory(userId, {
    name: "Comida teste",
    kind: "expense",
    icon: "utensils",
    color: 2,
    parentId: null,
    budgetGroup: "essentials",
  })
  const restaurants = await createCategory(userId, {
    name: "Restaurantes teste",
    kind: "expense",
    icon: "restaurant",
    color: 2,
    parentId: food.id,
    budgetGroup: "lifestyle",
  })
  const fun = await createCategory(userId, {
    name: "Lazer teste",
    kind: "expense",
    icon: "tag",
    color: 3,
    parentId: null,
    budgetGroup: "lifestyle",
  })
  const expense = (
    amountCents: bigint,
    categoryId: string,
    date = today,
  ): Extract<TransactionInput, { type: "expense" }> => ({
    type: "expense",
    amountCents,
    date,
    description: "",
    notes: null,
    tags: [],
    status: "paid",
    categoryId,
    accountId: bank.id,
    creditCardId: null,
    installments: 1,
    repeat: null,
  })
  return { userId, bank, food, restaurants, fun, expense }
}

const budgetNotifications = async (userId: string) =>
  (await listNotifications(userId)).filter((n) => n.type === "budget")

describe("budget alerts (spec 6.5)", () => {
  it("acceptance: going past 80% creates exactly one notification in the month", async () => {
    const s = await setup()
    await setBudget(s.userId, { categoryId: s.food.id, month, amountCents: 50000n })

    await createTransaction(s.userId, s.expense(30000n, s.food.id))
    await checkBudgetAlertsAfterChange(s.userId)
    expect(await budgetNotifications(s.userId)).toHaveLength(0)

    // A subcategory counts towards its parent: 300 + 120 = 84%.
    const [crossing] = await createTransaction(s.userId, s.expense(12000n, s.restaurants.id))
    await checkBudgetAlertsAfterChange(s.userId)
    let alerts = await budgetNotifications(s.userId)
    expect(alerts).toHaveLength(1)
    expect(alerts[0]).toMatchObject({
      title: "84% do orçamento de Comida teste",
      link: `/orcamentos?mes=${month}`,
    })
    expect(alerts[0]!.body).toMatch(/^Você já usou 84% do orçamento de Comida teste\./)

    // More spending under 100%, going back under 80% and over again, checking twice: still one.
    await createTransaction(s.userId, s.expense(1000n, s.food.id))
    await checkBudgetAlertsAfterChange(s.userId)
    const deleted = await deleteTransactions(s.userId, [crossing!.id])
    await checkBudgetAlertsAfterChange(s.userId)
    await restoreTransactions(s.userId, deleted)
    await checkBudgetAlertsAfterChange(s.userId)
    expect(await checkBudgetAlerts(db, s.userId, today)).toBe(0)
    expect(await budgetNotifications(s.userId)).toHaveLength(1)

    // 100% is its own alert, also once.
    await createTransaction(s.userId, s.expense(10000n, s.food.id))
    await checkBudgetAlertsAfterChange(s.userId)
    await checkBudgetAlertsAfterChange(s.userId)
    alerts = await budgetNotifications(s.userId)
    expect(alerts).toHaveLength(2)
    expect(alerts[0]!.title).toBe("Orçamento de Comida teste atingido")
    expect(alerts[0]!.body).toContain("Você passou")
  })

  it("jumping straight past 100% sends only the 100% alert; other months are separate", async () => {
    const s = await setup()
    const next = addMonths(month, 1)
    await setBudget(s.userId, { categoryId: s.fun.id, month, amountCents: 10000n })
    await setBudget(s.userId, { categoryId: s.fun.id, month: next, amountCents: 10000n })
    await createTransaction(s.userId, s.expense(20000n, s.fun.id))
    await createTransaction(s.userId, s.expense(9000n, s.fun.id, `${next}-10`))
    await checkBudgetAlertsAfterChange(s.userId)
    const alerts = await budgetNotifications(s.userId)
    expect(alerts.map((a) => a.title).sort()).toEqual([
      "90% do orçamento de Lazer teste",
      "Orçamento de Lazer teste atingido",
    ])
    // Past months are not checked.
    const old = addMonths(month, -2)
    await setBudget(s.userId, { categoryId: s.fun.id, month: old, amountCents: 100n })
    await createTransaction(s.userId, s.expense(5000n, s.fun.id, `${old}-05`))
    await checkBudgetAlertsAfterChange(s.userId)
    expect(await budgetNotifications(s.userId)).toHaveLength(2)
  })
})

describe("budgets screen and quick actions (spec 6.5 / 7.7)", () => {
  it("shows planned × spent, daily allowance and only valid budget targets", async () => {
    const s = await setup()
    await setBudget(s.userId, { categoryId: s.food.id, month, amountCents: 60000n })
    await createTransaction(s.userId, s.expense(15000n, s.restaurants.id))
    await createTransaction(s.userId, s.expense(5000n, s.fun.id))
    const view = await getBudgetMonth(s.userId, month, today)
    const food = view.items.find((i) => i.categoryId === s.food.id)!
    expect(food).toMatchObject({ budgetCents: 60000n, spentCents: 15000n, percent: 25 })
    expect(view.items.find((i) => i.categoryId === s.fun.id)).toMatchObject({
      budgetCents: null,
      spentCents: 5000n,
    })
    expect(view.items.some((i) => i.categoryId === s.restaurants.id)).toBe(false)
    expect(view.budgetedCents).toBe(60000n)
    expect(view.spentInBudgetsCents).toBe(15000n)
    expect(view.dailyAllowanceCents).toBeGreaterThan(0n)
    expect(view.budgetedByGroup.essentials).toBe(60000n)

    await expect(
      setBudget(s.userId, { categoryId: s.restaurants.id, month, amountCents: 1n }),
    ).rejects.toThrow(/categoria principal/)
    await setBudget(s.userId, { categoryId: s.food.id, month, amountCents: 0n })
    expect((await getBudgetMonth(s.userId, month, today)).budgetedCents).toBe(0n)
  })

  it("copies the previous month and suggests from the 3-month average, never overwriting", async () => {
    const s = await setup()
    const target = addMonths(month, 1)
    await expect(copyPreviousBudgets(s.userId, target)).rejects.toThrow(/não tem orçamentos/)
    await setBudget(s.userId, { categoryId: s.food.id, month, amountCents: 40000n })
    await setBudget(s.userId, { categoryId: s.fun.id, month, amountCents: 20000n })
    await setBudget(s.userId, { categoryId: s.fun.id, month: target, amountCents: 99900n })
    expect(await copyPreviousBudgets(s.userId, target)).toBe(1)
    const copied = await getBudgetMonth(s.userId, target, today)
    expect(copied.items.find((i) => i.categoryId === s.food.id)!.budgetCents).toBe(40000n)
    expect(copied.items.find((i) => i.categoryId === s.fun.id)!.budgetCents).toBe(99900n)

    // Spending in the 3 months before `later`: 300, 450, 0 → average 250 → R$ 250,00.
    const later = addMonths(month, 6)
    await createTransaction(s.userId, s.expense(30000n, s.fun.id, `${addMonths(later, -3)}-05`))
    await createTransaction(s.userId, s.expense(45000n, s.fun.id, `${addMonths(later, -2)}-05`))
    await createTransaction(s.userId, s.expense(1234n, s.food.id, `${addMonths(later, -1)}-05`))
    expect(await suggestBudgets(s.userId, later)).toBe(2)
    const suggested = await getBudgetMonth(s.userId, later, today)
    expect(suggested.items.find((i) => i.categoryId === s.fun.id)!.budgetCents).toBe(25000n)
    expect(suggested.items.find((i) => i.categoryId === s.food.id)!.budgetCents).toBe(1000n)
    expect(await suggestBudgets(s.userId, later)).toBe(0)
  })

  it("budgets follow merged categories and categories that become subcategories", async () => {
    const s = await setup()
    await setBudget(s.userId, { categoryId: s.food.id, month, amountCents: 40000n })
    await setBudget(s.userId, { categoryId: s.fun.id, month, amountCents: 10000n })
    await mergeCategories(s.userId, s.fun.id, s.food.id)
    const rows = await db.select().from(budget).where(eq(budget.userId, s.userId))
    expect(rows.map((r) => [r.categoryId, r.amountCents])).toEqual([[s.food.id, 50000n]])

    const other = await createCategory(s.userId, {
      name: "Outra teste",
      kind: "expense",
      icon: "tag",
      color: 4,
      parentId: null,
      budgetGroup: "lifestyle",
    })
    await setBudget(s.userId, { categoryId: other.id, month, amountCents: 5000n })
    await updateCategory(s.userId, other.id, {
      name: "Outra teste",
      kind: "expense",
      icon: "tag",
      color: 4,
      parentId: s.food.id,
      budgetGroup: "lifestyle",
    })
    const after = await db.select().from(budget).where(eq(budget.userId, s.userId))
    expect(after.map((r) => [r.categoryId, r.amountCents])).toEqual([[s.food.id, 55000n]])
  })
})

describe("goals (spec 6.6)", () => {
  it("contributions, achieving once with a notification, withdrawals and history", async () => {
    const s = await setup()
    const g = await createGoal(s.userId, {
      name: "Viagem",
      targetCents: 100000n,
      targetDate: addDays(today, 200),
      icon: "plane",
      color: 7,
      linkedAccountId: s.bank.id,
    })
    await addContribution(s.userId, {
      goalId: g.id,
      kind: "deposit",
      amountCents: 40000n,
      date: today,
      note: "Primeiro",
    })
    let [item] = await listGoals(s.userId, today)
    expect(item).toMatchObject({ savedCents: 40000n, status: "active", accountName: "Banco" })
    expect(item!.plan.kind).toBe("monthly")

    await expect(
      addContribution(s.userId, {
        goalId: g.id,
        kind: "withdraw",
        amountCents: 50000n,
        date: today,
        note: null,
      }),
    ).rejects.toThrow(/Não dá para retirar mais/)

    const reached = await addContribution(s.userId, {
      goalId: g.id,
      kind: "deposit",
      amountCents: 60000n,
      date: today,
      note: null,
    })
    expect(reached.achieved).toBe(true)
    ;[item] = await listGoals(s.userId, today)
    expect(item).toMatchObject({ status: "achieved", plan: { kind: "done" } })

    const out = await addContribution(s.userId, {
      goalId: g.id,
      kind: "withdraw",
      amountCents: 10000n,
      date: today,
      note: null,
    })
    expect((await listGoals(s.userId, today))[0]!.status).toBe("active")
    await deleteContribution(s.userId, out.id)
    expect((await listGoals(s.userId, today))[0]!.status).toBe("achieved")
    const goalAlerts = (await listNotifications(s.userId)).filter((n) => n.type === "goal_achieved")
    expect(goalAlerts).toHaveLength(1)
    expect(goalAlerts[0]!.title).toBe("Meta “Viagem” concluída!")

    const history = await listContributions(s.userId, g.id)
    expect(history.map((h) => h.amountCents)).toEqual([60000n, 40000n])
    await expect(deleteContribution(s.userId, history[1]!.id)).resolves.toBeUndefined()

    // Raising the target makes it active again; archived goals take no money.
    await updateGoal(s.userId, g.id, {
      name: "Viagem",
      targetCents: 200000n,
      targetDate: null,
      icon: "plane",
      color: 7,
      linkedAccountId: s.bank.id,
    })
    expect((await listGoals(s.userId, today))[0]).toMatchObject({
      status: "active",
      plan: { kind: "no-date" },
    })
    await setGoalArchived(s.userId, g.id, true)
    await expect(
      addContribution(s.userId, {
        goalId: g.id,
        kind: "deposit",
        amountCents: 1n,
        date: today,
        note: null,
      }),
    ).rejects.toThrow(/arquivada/)
    await setGoalArchived(s.userId, g.id, false)
    expect((await listGoals(s.userId, today))[0]!.status).toBe("active")

    // Deleting the linked account only unlinks it.
    const spare = await createAccount(s.userId, {
      name: "Poupança",
      type: "savings",
      initialBalanceCents: 0n,
      color: 2,
      icon: "piggy",
      includeInTotal: true,
    })
    await updateGoal(s.userId, g.id, {
      name: "Viagem",
      targetCents: 200000n,
      targetDate: null,
      icon: "plane",
      color: 7,
      linkedAccountId: spare.id,
    })
    await deleteAccount(s.userId, spare.id)
    expect((await listGoals(s.userId, today))[0]!.linkedAccountId).toBeNull()
  })
})

describe("notifications (spec 7.11)", () => {
  it("invoice due soon: once per invoice, not when paid; read state", async () => {
    const s = await setup()
    const card = await createCreditCard(s.userId, {
      name: "Roxinho",
      limitCents: 500000n,
      closingDay: 25,
      dueDay: 5,
      defaultPaymentAccountId: s.bank.id,
      color: 4,
      icon: "creditCard",
    })
    const purchase = { ...s.expense(30000n, s.fun.id), accountId: null, creditCardId: card.id }
    await createTransaction(s.userId, purchase)
    const invoice = invoiceForPurchase(card, today)
    const twoDaysBefore = addDays(invoice.dueDate, -2)
    expect(await checkInvoiceDueAlerts(db, s.userId, addDays(invoice.dueDate, -5))).toBe(0)
    expect(await checkInvoiceDueAlerts(db, s.userId, twoDaysBefore)).toBe(1)
    expect(await checkInvoiceDueAlerts(db, s.userId, addDays(invoice.dueDate, -1))).toBe(0)
    const [alert] = (await listNotifications(s.userId)).filter((n) => n.type === "invoice_due")
    expect(alert).toMatchObject({
      title: "Fatura do Roxinho vence em 2 dias",
      link: `/cartoes/${card.id}?fatura=${invoice.referenceMonth}`,
    })
    expect(alert!.body).toContain("Faltam R$")

    // A paid invoice (next month's purchase, paid in full) gets no alert.
    const nextInvoice = invoiceForPurchase(card, today, 1)
    await createTransaction(s.userId, { ...purchase, date: addDays(invoice.closingDate, 1) })
    await payInvoice(s.userId, {
      cardId: card.id,
      referenceMonth: nextInvoice.referenceMonth,
      accountId: s.bank.id,
      amountCents: 30000n,
      date: today,
    })
    expect(await checkInvoiceDueAlerts(db, s.userId, addDays(nextInvoice.dueDate, -1))).toBe(0)

    expect(await countUnread(s.userId)).toBe(1)
    await markNotificationsRead(s.userId, [alert!.id])
    expect(await countUnread(s.userId)).toBe(0)
    await db.insert(notification).values({
      userId: s.userId,
      type: "budget",
      title: "x",
      body: "y",
      dedupeKey: "test:1",
    })
    await markNotificationsRead(s.userId, null)
    const unread = await db
      .select()
      .from(notification)
      .where(and(eq(notification.userId, s.userId), eq(notification.dedupeKey, "test:1")))
    expect(unread[0]!.readAt).not.toBeNull()
  })
})
