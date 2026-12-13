import { APIError } from "better-auth/api"
import type { z } from "zod"
import { authErrorMessage, GENERIC_ERROR } from "@/lib/auth-errors"
import { UserFacingError } from "@/server/errors"
// Side effect: pt-BR messages for validation problems without a message of their own.
import "@/lib/zod-messages"

export type ActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string[] | undefined> }

export const ok = <T>(data: T): ActionResult<T> => ({ ok: true, data })

export function invalidInput(error: z.ZodError): ActionResult<never> {
  const flat = error.flatten().fieldErrors as Record<string, string[] | undefined>
  const first = Object.values(flat).flat()[0]
  return { ok: false, error: first ?? "Confira os dados informados.", fieldErrors: flat }
}

/** Converts Better Auth / unknown errors into a safe pt-BR message (no internals leaked). */
export function failure(error: unknown, fallback = GENERIC_ERROR): ActionResult<never> {
  if (error instanceof UserFacingError) return { ok: false, error: error.message }
  // Foreign key violation: a referenced row is missing or belongs to someone else.
  if (pgCode(error) === "23503") {
    return {
      ok: false,
      error: "Não encontramos um dos itens escolhidos. Atualize a página e tente de novo.",
    }
  }
  if (error instanceof APIError) {
    const body = error.body as { code?: string } | undefined
    return {
      ok: false,
      error: authErrorMessage({ code: body?.code, status: error.statusCode }, fallback),
    }
  }
  console.error("[action] unexpected error:", error instanceof Error ? error.name : "unknown")
  return { ok: false, error: fallback }
}

function pgCode(error: unknown): string | undefined {
  let current: unknown = error
  for (let i = 0; i < 3 && current && typeof current === "object"; i++) {
    const code = (current as { code?: unknown }).code
    if (typeof code === "string" && /^[0-9A-Z]{5}$/.test(code)) return code
    current = (current as { cause?: unknown }).cause
  }
  return undefined
}
