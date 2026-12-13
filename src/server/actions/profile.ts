"use server"

import { headers } from "next/headers"
import { revalidatePath } from "next/cache"
import { z } from "zod"
import { RATE_LIMIT_ERROR } from "@/lib/auth-errors"
import { emailSchema } from "@/lib/validators/auth"
import { preferencesSchema, profileSchema } from "@/lib/validators/finance"
import { auth } from "@/server/auth"
import { requireSession } from "@/server/auth/session"
import { updatePreferences } from "@/server/data/preferences"
import { consumeRateLimit, RATE_LIMITS } from "@/server/security/rate-limit"
import { recordAuditEvent } from "@/server/services/audit"
import { runAction } from "./_context"
import { type ActionResult, failure, invalidInput, ok } from "./result"

export async function updateProfileAction(input: unknown) {
  const result = await runAction(profileSchema, input, async (_userId, { name }) => {
    // Through Better Auth so the session's cached user is refreshed too.
    await auth.api.updateUser({ body: { name }, headers: await headers() })
  })
  if (result.ok) revalidatePath("/", "layout")
  return result
}

export async function updatePreferencesAction(input: unknown) {
  const result = await runAction(preferencesSchema.omit({ theme: true }), input, (userId, values) =>
    updatePreferences(userId, values),
  )
  if (result.ok) revalidatePath("/configuracoes/preferencias")
  return result
}

/** Saves the theme chosen in the switcher, so it follows the user to other devices. */
export async function saveThemeAction(input: unknown) {
  return runAction(preferencesSchema.pick({ theme: true }), input, (userId, values) =>
    updatePreferences(userId, values),
  )
}

/**
 * Starts an e-mail change: a confirmation link goes to the CURRENT address; after that, a
 * verification link goes to the new one. Answers the same way whether the new address is
 * free or already used (no account enumeration).
 */
export async function requestEmailChangeAction(input: unknown): Promise<ActionResult> {
  const { user } = await requireSession()
  const limit = await consumeRateLimit(`email-change:${user.id}`, RATE_LIMITS.sendEmail)
  if (!limit.allowed) return { ok: false, error: RATE_LIMIT_ERROR }

  const parsed = z.object({ newEmail: emailSchema }).safeParse(input)
  if (!parsed.success) return invalidInput(parsed.error)
  if (parsed.data.newEmail === user.email) {
    return { ok: false, error: "Esse já é o seu e-mail atual." }
  }

  const requestHeaders = await headers()
  try {
    await auth.api.changeEmail({
      body: {
        newEmail: parsed.data.newEmail,
        callbackURL: "/configuracoes/perfil?email=confirmacao",
      },
      headers: requestHeaders,
    })
  } catch (error) {
    return failure(error)
  }
  await recordAuditEvent({
    userId: user.id,
    event: "email_change_requested",
    headers: requestHeaders,
  })
  return ok(undefined)
}
