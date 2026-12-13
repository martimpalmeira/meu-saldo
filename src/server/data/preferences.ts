import "server-only"

import { eq, sql } from "drizzle-orm"
import { cache } from "react"
import { db } from "@/server/db"
import { ONBOARDING_STEPS, userPreferences } from "@/server/db/schema/preferences"
import { ensureUserDefaults } from "@/server/services/user-defaults"

export type Preferences = typeof userPreferences.$inferSelect

async function select(userId: string) {
  const [row] = await db.select().from(userPreferences).where(eq(userPreferences.userId, userId))
  return row ?? null
}

/**
 * Preferences of the user, creating them (and the default categories) if the sign-up hook
 * did not. Memoized per request.
 */
export const getPreferences = cache(async (userId: string): Promise<Preferences> => {
  const existing = await select(userId)
  if (existing) return existing
  await ensureUserDefaults(userId)
  const created = await select(userId)
  if (!created) throw new Error("Preferences could not be created")
  return created
})

type PreferencesPatch = Partial<
  Pick<Preferences, "timezone" | "weekStartsOn" | "theme" | "monthlyIncomeCents">
>

export async function updatePreferences(userId: string, patch: PreferencesPatch) {
  await getPreferences(userId)
  await db.update(userPreferences).set(patch).where(eq(userPreferences.userId, userId))
}

/** Saves onboarding progress: the step only moves forward (never back to an earlier step). */
export async function advanceOnboarding(userId: string, step: number) {
  const next = Math.min(Math.max(step, 0), ONBOARDING_STEPS)
  await getPreferences(userId)
  await db
    .update(userPreferences)
    .set({ onboardingStep: sql`GREATEST(${userPreferences.onboardingStep}, ${next})` })
    .where(eq(userPreferences.userId, userId))
}

export async function completeOnboarding(userId: string) {
  await getPreferences(userId)
  await db
    .update(userPreferences)
    .set({
      onboardingStep: ONBOARDING_STEPS,
      onboardingCompletedAt: sql`COALESCE(${userPreferences.onboardingCompletedAt}, now())`,
    })
    .where(eq(userPreferences.userId, userId))
}
