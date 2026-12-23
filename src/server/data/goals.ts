import "server-only"

import { and, asc, desc, eq, sql } from "drizzle-orm"
import { cache } from "react"
import type { IsoDate } from "@/lib/dates"
import { monthlyPlan } from "@/lib/goals"
import { formatCents } from "@/lib/money"
import type { ContributionInput, GoalInput } from "@/lib/validators/planning"
import { db } from "@/server/db"
import { financialAccount, goal, goalContribution } from "@/server/db/schema"
import { NotFoundError, UserFacingError } from "@/server/errors"
import type { Executor } from "./invoice-core"
import { notify } from "./notifications"

/*
 * Savings goals (spec 6.6). Saved = sum of contributions (deposits +, withdrawals −); it is never
 * stored. The status follows it: "achieved" once saved reaches the target (with a notification,
 * only the first time), back to "active" if a withdrawal takes it below.
 */

const savedSql = sql<string>`COALESCE((SELECT SUM(c.amount_cents) FROM ${goalContribution} c WHERE c.user_id = ${goal.userId} AND c.goal_id = ${goal.id}), 0)`

/** Memoized per request: the home screen and the report both need it. */
export const listGoals = cache(async (userId: string, today: IsoDate) => {
  const rows = await db
    .select({
      goal,
      saved: savedSql,
      accountName: financialAccount.name,
    })
    .from(goal)
    .leftJoin(
      financialAccount,
      and(eq(financialAccount.userId, goal.userId), eq(financialAccount.id, goal.linkedAccountId)),
    )
    .where(eq(goal.userId, userId))
    .orderBy(asc(goal.createdAt))
  return rows.map(({ goal: g, saved, accountName }) => {
    const savedCents = BigInt(saved)
    return {
      id: g.id,
      name: g.name,
      targetCents: g.targetCents,
      targetDate: g.targetDate,
      icon: g.icon,
      color: g.color,
      linkedAccountId: g.linkedAccountId,
      accountName,
      status: g.status,
      achievedAt: g.achievedAt,
      savedCents,
      plan: monthlyPlan(savedCents, g.targetCents, g.targetDate, today),
    }
  })
})

export type GoalItem = Awaited<ReturnType<typeof listGoals>>[number]

async function requireGoal(ex: Executor, userId: string, id: string, lock = false) {
  const query = ex
    .select()
    .from(goal)
    .where(and(eq(goal.userId, userId), eq(goal.id, id)))
  const [row] = lock ? await query.for("update") : await query
  if (!row) throw new NotFoundError("Não encontramos essa meta.")
  return row
}

async function savedOf(ex: Executor, userId: string, goalId: string) {
  const [row] = await ex
    .select({ saved: sql<string>`COALESCE(SUM(${goalContribution.amountCents}), 0)` })
    .from(goalContribution)
    .where(and(eq(goalContribution.userId, userId), eq(goalContribution.goalId, goalId)))
  return BigInt(row?.saved ?? "0")
}

async function checkAccount(
  ex: Executor,
  userId: string,
  accountId: string | null,
  current: string | null,
) {
  if (!accountId) return
  const [row] = await ex
    .select({ archivedAt: financialAccount.archivedAt })
    .from(financialAccount)
    .where(and(eq(financialAccount.userId, userId), eq(financialAccount.id, accountId)))
  if (!row) throw new NotFoundError("Não encontramos essa conta.")
  if (row.archivedAt && accountId !== current) {
    throw new UserFacingError("Essa conta está arquivada. Restaure-a para usar de novo.")
  }
}

/**
 * Brings the status in line with the saved amount. Returns true when the goal was just
 * achieved (the caller shows the celebration).
 */
async function refreshGoalStatus(ex: Executor, userId: string, goalId: string) {
  const g = await requireGoal(ex, userId, goalId)
  if (g.status === "archived") return false
  const saved = await savedOf(ex, userId, goalId)
  const reached = saved >= g.targetCents
  if (reached && g.status === "active") {
    await ex
      .update(goal)
      .set({ status: "achieved", achievedAt: new Date() })
      .where(and(eq(goal.userId, userId), eq(goal.id, goalId)))
    await notify(ex, userId, {
      type: "goal_achieved",
      title: `Meta “${g.name}” concluída!`,
      body: `Você juntou ${formatCents(saved)}. Parabéns pela conquista!`,
      link: "/metas",
      dedupeKey: `goal-achieved:${goalId}`,
    })
    return true
  }
  if (!reached && g.status === "achieved") {
    await ex
      .update(goal)
      .set({ status: "active", achievedAt: null })
      .where(and(eq(goal.userId, userId), eq(goal.id, goalId)))
  }
  return false
}

export async function createGoal(userId: string, values: GoalInput) {
  return db.transaction(async (tx) => {
    await checkAccount(tx, userId, values.linkedAccountId, null)
    const [row] = await tx
      .insert(goal)
      .values({ userId, ...values })
      .returning()
    return row!
  })
}

export async function updateGoal(userId: string, id: string, values: GoalInput) {
  return db.transaction(async (tx) => {
    const current = await requireGoal(tx, userId, id, true)
    await checkAccount(tx, userId, values.linkedAccountId, current.linkedAccountId)
    await tx
      .update(goal)
      .set(values)
      .where(and(eq(goal.userId, userId), eq(goal.id, id)))
    return { achieved: await refreshGoalStatus(tx, userId, id) }
  })
}

/** Archiving takes the goal out of the list; restoring brings back its real status. */
export async function setGoalArchived(userId: string, id: string, archived: boolean) {
  await db.transaction(async (tx) => {
    await requireGoal(tx, userId, id, true)
    if (archived) {
      await tx
        .update(goal)
        .set({ status: "archived" })
        .where(and(eq(goal.userId, userId), eq(goal.id, id)))
      return
    }
    const g = await requireGoal(tx, userId, id)
    const saved = await savedOf(tx, userId, id)
    await tx
      .update(goal)
      .set({ status: saved >= g.targetCents ? "achieved" : "active" })
      .where(and(eq(goal.userId, userId), eq(goal.id, id)))
  })
}

/** Deletes the goal and its history (contributions are not transactions: balances stay). */
export async function deleteGoal(userId: string, id: string) {
  const deleted = await db
    .delete(goal)
    .where(and(eq(goal.userId, userId), eq(goal.id, id)))
    .returning({ id: goal.id })
  if (deleted.length === 0) throw new NotFoundError("Não encontramos essa meta.")
}

/** Deposit (+) or withdrawal (−). Returns whether the goal was just achieved. */
export async function addContribution(userId: string, input: ContributionInput) {
  return db.transaction(async (tx) => {
    const g = await requireGoal(tx, userId, input.goalId, true)
    if (g.status === "archived") {
      throw new UserFacingError("Essa meta está arquivada. Restaure-a para movimentar.")
    }
    if (input.kind === "withdraw") {
      const saved = await savedOf(tx, userId, g.id)
      if (input.amountCents > saved) {
        throw new UserFacingError(
          `Não dá para retirar mais do que está guardado (${formatCents(saved)}).`,
        )
      }
    }
    const [row] = await tx
      .insert(goalContribution)
      .values({
        userId,
        goalId: g.id,
        amountCents: input.kind === "withdraw" ? -input.amountCents : input.amountCents,
        date: input.date,
        note: input.note,
      })
      .returning({ id: goalContribution.id })
    return { id: row!.id, achieved: await refreshGoalStatus(tx, userId, g.id) }
  })
}

/** Removes a contribution made by mistake (a deposit cannot take the total below zero). */
export async function deleteContribution(userId: string, id: string) {
  await db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(goalContribution)
      .where(and(eq(goalContribution.userId, userId), eq(goalContribution.id, id)))
    if (!row) throw new NotFoundError("Não encontramos esse registro.")
    await requireGoal(tx, userId, row.goalId, true)
    const saved = await savedOf(tx, userId, row.goalId)
    if (saved - row.amountCents < 0n) {
      throw new UserFacingError(
        "Sem esse depósito o guardado ficaria negativo. Exclua antes a retirada que veio depois.",
      )
    }
    await tx
      .delete(goalContribution)
      .where(and(eq(goalContribution.userId, userId), eq(goalContribution.id, id)))
    await refreshGoalStatus(tx, userId, row.goalId)
  })
}

export async function listContributions(userId: string, goalId: string) {
  await requireGoal(db, userId, goalId)
  return db
    .select({
      id: goalContribution.id,
      amountCents: goalContribution.amountCents,
      date: goalContribution.date,
      note: goalContribution.note,
    })
    .from(goalContribution)
    .where(and(eq(goalContribution.userId, userId), eq(goalContribution.goalId, goalId)))
    .orderBy(desc(goalContribution.date), desc(goalContribution.createdAt))
}

export type ContributionItem = Awaited<ReturnType<typeof listContributions>>[number]
