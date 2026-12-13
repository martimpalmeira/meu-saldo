"use server"

import { revalidatePath } from "next/cache"
import { recurringRuleSchema, ruleIdSchema, rulePauseSchema } from "@/lib/validators/recurrences"
import { deleteRule, endRule, setRulePaused, updateRule } from "@/server/data/recurrences"
import { runAction } from "./_context"

/** Rules create transactions: balances and lists change everywhere. */
function refresh() {
  revalidatePath("/", "layout")
}

export async function updateRecurrenceAction(input: unknown) {
  const result = await runAction(recurringRuleSchema, input, (userId, values) =>
    updateRule(userId, values),
  )
  if (result.ok) refresh()
  return result
}

export async function setRecurrencePausedAction(input: unknown) {
  const result = await runAction(rulePauseSchema, input, (userId, { id, paused }) =>
    setRulePaused(userId, id, paused),
  )
  if (result.ok) refresh()
  return result
}

export async function endRecurrenceAction(input: unknown) {
  const result = await runAction(ruleIdSchema, input, (userId, { id }) => endRule(userId, id))
  if (result.ok) refresh()
  return result
}

export async function deleteRecurrenceAction(input: unknown) {
  const result = await runAction(ruleIdSchema, input, (userId, { id }) => deleteRule(userId, id))
  if (result.ok) refresh()
  return result
}
