"use server"

import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { z } from "zod"
import { RATE_LIMIT_ERROR } from "@/lib/auth-errors"
import { auth } from "@/server/auth"
import { requireSession } from "@/server/auth/session"
import { getSignInMethods } from "@/server/data/accounts-auth"
import { deleteUserAccount } from "@/server/data/user-account"
import { consumeRateLimit, RATE_LIMITS } from "@/server/security/rate-limit"
import { recordAuditEvent } from "@/server/services/audit"
import { type ActionResult, invalidInput } from "./result"

/** Accounts without a password (Google only) prove it is them by signing in again recently. */
const RECENT_SIGN_IN_MINUTES = 15

const deleteAccountSchema = z.object({
  confirmation: z.string().trim().max(20),
  password: z.string().max(200).optional(),
  code: z.string().trim().max(40).optional(),
})

/**
 * Deletes the account and all its data (spec 7.12 / LGPD): type "EXCLUIR" + password, plus a
 * 2FA code (authenticator app or backup code) when 2FA is on. Order: session → rate limit →
 * Zod → identity checks → audit → sign out → delete. The `userId` only ever comes from the session.
 */
export async function deleteAccountAction(input: unknown): Promise<ActionResult> {
  const session = await requireSession()
  const userId = session.user.id
  const limit = await consumeRateLimit(`security:${userId}`, RATE_LIMITS.securityAction)
  if (!limit.allowed) return { ok: false, error: RATE_LIMIT_ERROR }
  const parsed = deleteAccountSchema.safeParse(input)
  if (!parsed.success) return invalidInput(parsed.error)
  const { confirmation, password, code } = parsed.data
  const requestHeaders = await headers()

  if (confirmation.toUpperCase() !== "EXCLUIR") {
    return { ok: false, error: "Digite EXCLUIR para confirmar." }
  }

  const methods = await getSignInMethods(userId)
  if (methods.hasPassword) {
    if (!password) return { ok: false, error: "Digite sua senha para confirmar." }
    try {
      await auth.api.verifyPassword({ body: { password }, headers: requestHeaders })
    } catch {
      return { ok: false, error: "Senha incorreta." }
    }
  } else {
    const age = Date.now() - new Date(session.session.createdAt).getTime()
    if (age > RECENT_SIGN_IN_MINUTES * 60_000) {
      return {
        ok: false,
        error: "Por segurança, entre de novo com o Google e depois exclua a conta.",
      }
    }
  }

  if (session.user.twoFactorEnabled) {
    const compact = (code ?? "").replace(/\s/g, "")
    if (!compact) {
      return { ok: false, error: "Digite o código do app autenticador ou um código de backup." }
    }
    try {
      if (/^\d{6}$/.test(compact)) {
        await auth.api.verifyTOTP({ body: { code: compact }, headers: requestHeaders })
      } else {
        await auth.api.verifyBackupCode({ body: { code: compact }, headers: requestHeaders })
      }
    } catch {
      return { ok: false, error: "Código inválido. Confira o app autenticador e tente de novo." }
    }
  }

  await recordAuditEvent({ userId, event: "account_deleted", headers: requestHeaders })
  // Sign out first so the browser's session cookies are cleared, then remove everything.
  await auth.api.signOut({ headers: requestHeaders }).catch(() => undefined)
  await deleteUserAccount(userId)
  redirect("/conta-excluida")
}
