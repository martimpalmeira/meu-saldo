import "server-only"

import type { z } from "zod"
import { RATE_LIMIT_ERROR } from "@/lib/auth-errors"
import { requireSession } from "@/server/auth/session"
import { consumeRateLimit, RATE_LIMITS } from "@/server/security/rate-limit"
import { type ActionResult, failure, invalidInput } from "./result"

/**
 * Standard pipeline for domain Server Actions (spec 6.1):
 * 1. session (userId ALWAYS from the session), 2. rate limit, 3. Zod validation,
 * 4. the handler, which only calls data functions scoped by that userId.
 * Business-rule errors become friendly messages; anything else is logged without data.
 */
export async function runAction<S extends z.ZodType, T>(
  schema: S,
  input: unknown,
  handler: (userId: string, values: z.output<S>) => Promise<T>,
): Promise<ActionResult<T>> {
  const { user } = await requireSession()
  const limit = await consumeRateLimit(`mutation:${user.id}`, RATE_LIMITS.mutation)
  if (!limit.allowed) return { ok: false, error: RATE_LIMIT_ERROR }

  const parsed = schema.safeParse(input)
  if (!parsed.success) return invalidInput(parsed.error)
  try {
    return { ok: true, data: await handler(user.id, parsed.data) }
  } catch (error) {
    return failure(error)
  }
}
