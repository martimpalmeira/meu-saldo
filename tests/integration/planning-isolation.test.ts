import { eq } from "drizzle-orm"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { monthOf, todayInTimeZone } from "@/lib/dates"
import {
  addContributionAction,
  deleteContributionAction,
  deleteGoalAction,
  listContributionsAction,
  markNotificationsReadAction,
  setBudgetAction,
  setGoalArchivedAction,
  updateGoalAction,
} from "@/server/actions/planning"
import { createAccount } from "@/server/data/accounts"
import { getBudgetMonth, setBudget } from "@/server/data/budgets"
import { createCategory } from "@/server/data/categories"
import {
  addContribution,
  createGoal,
  deleteContribution,
  deleteGoal,
  listContributions,
  listGoals,
  setGoalArchived,
  updateGoal,
} from "@/server/data/goals"
import { countUnread, listNotifications, markNotificationsRead } from "@/server/data/notifications"
import { db } from "@/server/db"
import { budget, goal, goalContribution, notification } from "@/server/db/schema"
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
const month = monthOf(today)

/** Ana has a budget, a goal with money and a notification; Bruno is signed in. */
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
  const [anaAccount, brunoAccount] = await Promise.all([account(anaId), account(brunoId)])
  const anaCategory = await createCategory(anaId, {
    name: "Lazer isolamento",
    kind: "expense",
    icon: "tag",
    color: 2,
    parentId: null,
    budgetGroup: "lifestyle",
  })
  await setBudget(anaId, { categoryId: anaCategory.id, month, amountCents: 50000n })
  const anaGoal = await createGoal(anaId, {
    name: "Reserva da Ana",
    targetCents: 100000n,
    targetDate: null,
    icon: "piggy",
    color: 5,
    linkedAccountId: anaAccount.id,
  })
  const deposit = await addContribution(anaId, {
    goalId: anaGoal.id,
    kind: "deposit",
    amountCents: 30000n,
    date: today,
    note: null,
  })
  const [note] = await db
    .insert(notification)
    .values({ userId: anaId, type: "budget", title: "Da Ana", body: "x", dedupeKey: "iso:1" })
    .returning()
  current.headers = requestHeaders(bruno.cookie)
  const goalValues = {
    name: "Hackeada",
    targetCents: 1n,
    targetDate: null,
    icon: "piggy" as const,
    color: 1,
    linkedAccountId: null,
  }
  return {
    anaId,
    brunoId,
    anaAccount,
    brunoAccount,
    anaCategory,
    anaGoal,
    depositId: deposit.id,
    noteId: note!.id,
    goalValues,
  }
}

async function anaIntact(s: Awaited<ReturnType<typeof setup>>) {
  const [b] = await db.select().from(budget).where(eq(budget.userId, s.anaId))
  expect(b!.amountCents).toBe(50000n)
  const [item] = await listGoals(s.anaId, today)
  expect(item).toMatchObject({ name: "Reserva da Ana", savedCents: 30000n, status: "active" })
  expect(await countUnread(s.anaId)).toBe(1)
}

describe("planning isolation (data layer)", () => {
  beforeEach(() => {
    current.headers = new Headers()
  })

  it("never shows another user's budgets, goals or notifications", async () => {
    const s = await setup()
    const view = await getBudgetMonth(s.brunoId, month, today)
    expect(view.items.some((i) => i.categoryId === s.anaCategory.id)).toBe(false)
    expect(view.budgetedCents).toBe(0n)
    expect(await listGoals(s.brunoId, today)).toEqual([])
    expect(await listNotifications(s.brunoId)).toEqual([])
    await expect(listContributions(s.brunoId, s.anaGoal.id)).rejects.toThrow()
  })

  it("rejects every write on another user's rows", async () => {
    const s = await setup()
    await expect(
      setBudget(s.brunoId, { categoryId: s.anaCategory.id, month, amountCents: 1n }),
    ).rejects.toThrow()
    await expect(updateGoal(s.brunoId, s.anaGoal.id, s.goalValues)).rejects.toThrow()
    await expect(setGoalArchived(s.brunoId, s.anaGoal.id, true)).rejects.toThrow()
    await expect(deleteGoal(s.brunoId, s.anaGoal.id)).rejects.toThrow()
    await expect(
      addContribution(s.brunoId, {
        goalId: s.anaGoal.id,
        kind: "withdraw",
        amountCents: 30000n,
        date: today,
        note: null,
      }),
    ).rejects.toThrow()
    await expect(deleteContribution(s.brunoId, s.depositId)).rejects.toThrow()
    // His goal cannot point to her account.
    await expect(
      createGoal(s.brunoId, { ...s.goalValues, linkedAccountId: s.anaAccount.id }),
    ).rejects.toThrow()
    // Marking her notification as read does nothing.
    await markNotificationsRead(s.brunoId, [s.noteId])
    await markNotificationsRead(s.brunoId, null)
    await anaIntact(s)
  })

  it("the database refuses links across users", async () => {
    const s = await setup()
    await expect(
      db
        .insert(budget)
        .values({ userId: s.brunoId, categoryId: s.anaCategory.id, month, amountCents: 1n }),
    ).rejects.toThrow()
    await expect(
      db.insert(goal).values({
        userId: s.brunoId,
        name: "x",
        targetCents: 1n,
        icon: "piggy",
        color: 1,
        linkedAccountId: s.anaAccount.id,
      }),
    ).rejects.toThrow()
    await expect(
      db
        .insert(goalContribution)
        .values({ userId: s.brunoId, goalId: s.anaGoal.id, amountCents: -30000n, date: today }),
    ).rejects.toThrow()
    await anaIntact(s)
  })
})

describe("planning isolation (Server Actions)", () => {
  beforeEach(() => {
    current.headers = new Headers()
  })

  it("refuses every action on another user's rows", async () => {
    const s = await setup()
    const results = await Promise.all([
      setBudgetAction({ categoryId: s.anaCategory.id, month, amountCents: 1n }),
      updateGoalAction({ ...s.goalValues, id: s.anaGoal.id }),
      setGoalArchivedAction({ id: s.anaGoal.id, archived: true }),
      deleteGoalAction({ id: s.anaGoal.id }),
      addContributionAction({
        goalId: s.anaGoal.id,
        kind: "withdraw",
        amountCents: 1n,
        date: today,
      }),
      deleteContributionAction({ id: s.depositId }),
      listContributionsAction({ goalId: s.anaGoal.id }),
    ])
    for (const r of results) expect(r.ok).toBe(false)
    await markNotificationsReadAction({ ids: [s.noteId] })
    await anaIntact(s)
  })

  it("requires a session", async () => {
    await expect(markNotificationsReadAction({ ids: null })).rejects.toThrow(
      /NEXT_REDIRECT:\/entrar/,
    )
  })
})
