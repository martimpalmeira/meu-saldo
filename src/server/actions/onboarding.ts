"use server"

import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { z } from "zod"
import {
  accountSchema,
  creditCardSchema,
  idSchema,
  incomeSchema,
  profileSchema,
} from "@/lib/validators/finance"
import { auth } from "@/server/auth"
import { createAccount } from "@/server/data/accounts"
import { archiveCategories } from "@/server/data/categories"
import { createCreditCard } from "@/server/data/credit-cards"
import { advanceOnboarding, completeOnboarding, updatePreferences } from "@/server/data/preferences"
import { headers } from "next/headers"
import { runAction } from "./_context"

/*
 * Onboarding (spec 7.2). Each step saves its data and the step reached, so the user can
 * close the app and continue later. Every step can be skipped.
 */

const step = z.number().int().min(1).max(6)

export async function saveNameStepAction(input: unknown) {
  return runAction(profileSchema, input, async (userId, { name }) => {
    await auth.api.updateUser({ body: { name }, headers: await headers() })
    await advanceOnboarding(userId, 1)
  })
}

export async function saveAccountStepAction(input: unknown) {
  return runAction(accountSchema, input, async (userId, values) => {
    const row = await createAccount(userId, values)
    await advanceOnboarding(userId, 2)
    return { id: row.id, name: row.name }
  })
}

export async function saveCardStepAction(input: unknown) {
  return runAction(creditCardSchema, input, async (userId, values) => {
    await createCreditCard(userId, values)
    await advanceOnboarding(userId, 3)
  })
}

export async function saveCategoriesStepAction(input: unknown) {
  return runAction(
    z.object({ archiveIds: z.array(idSchema).max(300) }),
    input,
    async (userId, { archiveIds }) => {
      await archiveCategories(userId, archiveIds)
      await advanceOnboarding(userId, 4)
    },
  )
}

export async function saveIncomeStepAction(input: unknown) {
  return runAction(incomeSchema, input, async (userId, { monthlyIncomeCents }) => {
    await updatePreferences(userId, { monthlyIncomeCents })
    await advanceOnboarding(userId, 5)
  })
}

export async function skipStepAction(input: unknown) {
  return runAction(z.object({ step }), input, (userId, values) =>
    advanceOnboarding(userId, values.step),
  )
}

export async function finishOnboardingAction() {
  const result = await runAction(z.undefined(), undefined, (userId) => completeOnboarding(userId))
  if (!result.ok) return result
  // The browser may remember that /inicio led back here (staleTimes in next.config.ts).
  revalidatePath("/", "layout")
  redirect("/inicio")
}
