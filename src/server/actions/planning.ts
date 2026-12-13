"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { idSchema } from "@/lib/validators/finance"
import {
  budgetMonthSchema,
  budgetSchema,
  contributionSchema,
  goalArchiveSchema,
  goalSchema,
  goalUpdateSchema,
} from "@/lib/validators/planning"
import { copyPreviousBudgets, setBudget, suggestBudgets } from "@/server/data/budgets"
import {
  addContribution,
  createGoal,
  deleteContribution,
  deleteGoal,
  listContributions,
  setGoalArchived,
  updateGoal,
} from "@/server/data/goals"
import { markNotificationsRead } from "@/server/data/notifications"
import { runAction } from "./_context"

/** Budgets, goals and the bell counter show in several screens. */
function refresh() {
  revalidatePath("/", "layout")
}

async function done<T extends { ok: boolean }>(result: Promise<T>) {
  const r = await result
  if (r.ok) refresh()
  return r
}

/* ------------------------------------------------------------------ budgets */

export async function setBudgetAction(input: unknown) {
  return done(runAction(budgetSchema, input, (userId, values) => setBudget(userId, values)))
}

export async function copyPreviousBudgetsAction(input: unknown) {
  return done(
    runAction(budgetMonthSchema, input, async (userId, { month }) => ({
      count: await copyPreviousBudgets(userId, month),
    })),
  )
}

export async function suggestBudgetsAction(input: unknown) {
  return done(
    runAction(budgetMonthSchema, input, async (userId, { month }) => ({
      count: await suggestBudgets(userId, month),
    })),
  )
}

/* ------------------------------------------------------------------ goals */

export async function createGoalAction(input: unknown) {
  return done(
    runAction(goalSchema, input, async (userId, values) => ({
      id: (await createGoal(userId, values)).id,
    })),
  )
}

export async function updateGoalAction(input: unknown) {
  return done(
    runAction(goalUpdateSchema, input, (userId, { id, ...values }) =>
      updateGoal(userId, id, values),
    ),
  )
}

export async function setGoalArchivedAction(input: unknown) {
  return done(
    runAction(goalArchiveSchema, input, (userId, { id, archived }) =>
      setGoalArchived(userId, id, archived),
    ),
  )
}

export async function deleteGoalAction(input: unknown) {
  return done(
    runAction(z.object({ id: idSchema }), input, (userId, { id }) => deleteGoal(userId, id)),
  )
}

export async function addContributionAction(input: unknown) {
  return done(
    runAction(contributionSchema, input, (userId, values) => addContribution(userId, values)),
  )
}

export async function deleteContributionAction(input: unknown) {
  return done(
    runAction(z.object({ id: idSchema }), input, (userId, { id }) =>
      deleteContribution(userId, id),
    ),
  )
}

/** History of a goal, loaded when its dialog opens. */
export async function listContributionsAction(input: unknown) {
  return runAction(z.object({ goalId: idSchema }), input, (userId, { goalId }) =>
    listContributions(userId, goalId),
  )
}

/* ------------------------------------------------------------------ notifications */

/** Marks some notifications (or all, without ids) as read. */
export async function markNotificationsReadAction(input: unknown) {
  return done(
    runAction(
      z.object({ ids: z.array(idSchema).min(1).max(200).nullable() }),
      input,
      (userId, { ids }) => markNotificationsRead(userId, ids),
    ),
  )
}
