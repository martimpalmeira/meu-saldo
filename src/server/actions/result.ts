import { APIError } from "better-auth/api"
import type { z } from "zod"
import { authErrorMessage, GENERIC_ERROR } from "@/lib/auth-errors"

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
