"use server"

import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { revalidatePath } from "next/cache"
import QRCode from "qrcode"
import { z } from "zod"
import { RATE_LIMIT_ERROR } from "@/lib/auth-errors"
import {
  changePasswordSchema,
  confirmPasswordSchema,
  setPasswordSchema,
  totpCodeSchema,
} from "@/lib/validators/auth"
import { auth } from "@/server/auth"
import { requireSession } from "@/server/auth/session"
import { runInBackground } from "@/server/background"
import { findOwnSessionToken } from "@/server/data/sessions"
import { appUrl, sendEmail } from "@/server/email/send"
import { consumeRateLimit, RATE_LIMITS } from "@/server/security/rate-limit"
import { recordAuditEvent } from "@/server/services/audit"
import { type ActionResult, failure, invalidInput, ok } from "./result"

const SECURITY_PATH = "/configuracoes/seguranca"

/**
 * Every action here: (1) validates the session, (2) validates input with Zod,
 * (3) rate limits per user (auth.api server calls bypass Better Auth's own limiter),
 * (4) only touches resources owned by the session user.
 */
async function guard() {
  const session = await requireSession()
  const limit = await consumeRateLimit(`security:${session.user.id}`, RATE_LIMITS.securityAction)
  return { session, limited: !limit.allowed, requestHeaders: await headers() }
}

export async function changePasswordAction(input: unknown): Promise<ActionResult> {
  const { session, limited, requestHeaders } = await guard()
  if (limited) return { ok: false, error: RATE_LIMIT_ERROR }
  const parsed = changePasswordSchema.safeParse(input)
  if (!parsed.success) return invalidInput(parsed.error)

  try {
    await auth.api.changePassword({
      body: {
        currentPassword: parsed.data.currentPassword,
        newPassword: parsed.data.newPassword,
        revokeOtherSessions: true,
      },
      headers: requestHeaders,
    })
  } catch (error) {
    return failure(error)
  }

  await recordAuditEvent({
    userId: session.user.id,
    event: "password_changed",
    headers: requestHeaders,
  })
  runInBackground(
    sendEmail({
      to: session.user.email,
      template: "passwordChanged",
      data: { name: session.user.name, when: new Date(), supportUrl: `${appUrl()}/esqueci-senha` },
    }),
    "password-changed-email",
  )
  revalidatePath(SECURITY_PATH)
  return ok(undefined)
}

/** For accounts created with Google: adds a password (needed to enable 2FA). */
export async function setPasswordAction(input: unknown): Promise<ActionResult> {
  const { session, limited, requestHeaders } = await guard()
  if (limited) return { ok: false, error: RATE_LIMIT_ERROR }
  const parsed = setPasswordSchema.safeParse(input)
  if (!parsed.success) return invalidInput(parsed.error)

  try {
    await auth.api.setPassword({
      body: { newPassword: parsed.data.newPassword },
      headers: requestHeaders,
    })
  } catch (error) {
    return failure(error)
  }
  await recordAuditEvent({
    userId: session.user.id,
    event: "password_set",
    headers: requestHeaders,
  })
  revalidatePath(SECURITY_PATH)
  return ok(undefined)
}

export type TwoFactorSetup = { qrCodeDataUrl: string; secret: string; backupCodes: string[] }

/** Step 1 of enabling 2FA: checks the password and returns the QR code + backup codes. */
export async function startTwoFactorSetupAction(
  input: unknown,
): Promise<ActionResult<TwoFactorSetup>> {
  const { limited, requestHeaders } = await guard()
  if (limited) return { ok: false, error: RATE_LIMIT_ERROR }
  const parsed = confirmPasswordSchema.safeParse(input)
  if (!parsed.success) return invalidInput(parsed.error)

  try {
    const result = await auth.api.enableTwoFactor({
      body: { password: parsed.data.password },
      headers: requestHeaders,
    })
    if (!("totpURI" in result) || !result.totpURI) return failure(null)
    // The QR code is rendered on the server: the TOTP secret never goes to third parties.
    const qrCodeDataUrl = await QRCode.toDataURL(result.totpURI, { margin: 1, width: 240 })
    const secret = new URL(result.totpURI).searchParams.get("secret") ?? ""
    return ok({ qrCodeDataUrl, secret, backupCodes: result.backupCodes })
  } catch (error) {
    return failure(error)
  }
}

/** Step 2: confirms the first code from the authenticator app, which turns 2FA on. */
export async function confirmTwoFactorAction(input: unknown): Promise<ActionResult> {
  const { session, limited, requestHeaders } = await guard()
  if (limited) return { ok: false, error: RATE_LIMIT_ERROR }
  const parsed = z.object({ code: totpCodeSchema }).safeParse(input)
  if (!parsed.success) return invalidInput(parsed.error)

  try {
    await auth.api.verifyTOTP({ body: { code: parsed.data.code }, headers: requestHeaders })
  } catch (error) {
    return failure(error, "Código incorreto. Confira no aplicativo e tente de novo.")
  }
  await recordAuditEvent({
    userId: session.user.id,
    event: "two_factor_enabled",
    headers: requestHeaders,
  })
  revalidatePath(SECURITY_PATH)
  return ok(undefined)
}

export async function disableTwoFactorAction(input: unknown): Promise<ActionResult> {
  const { session, limited, requestHeaders } = await guard()
  if (limited) return { ok: false, error: RATE_LIMIT_ERROR }
  const parsed = confirmPasswordSchema.safeParse(input)
  if (!parsed.success) return invalidInput(parsed.error)

  try {
    await auth.api.disableTwoFactor({
      body: { password: parsed.data.password },
      headers: requestHeaders,
    })
  } catch (error) {
    return failure(error)
  }
  await recordAuditEvent({
    userId: session.user.id,
    event: "two_factor_disabled",
    headers: requestHeaders,
  })
  runInBackground(
    sendEmail({
      to: session.user.email,
      template: "twoFactorDisabled",
      data: {
        name: session.user.name,
        when: new Date(),
        securityUrl: `${appUrl()}${SECURITY_PATH}`,
      },
    }),
    "two-factor-disabled-email",
  )
  revalidatePath(SECURITY_PATH)
  return ok(undefined)
}

export async function regenerateBackupCodesAction(
  input: unknown,
): Promise<ActionResult<{ backupCodes: string[] }>> {
  const { session, limited, requestHeaders } = await guard()
  if (limited) return { ok: false, error: RATE_LIMIT_ERROR }
  const parsed = confirmPasswordSchema.safeParse(input)
  if (!parsed.success) return invalidInput(parsed.error)

  try {
    const result = await auth.api.generateBackupCodes({
      body: { password: parsed.data.password },
      headers: requestHeaders,
    })
    await recordAuditEvent({
      userId: session.user.id,
      event: "backup_codes_regenerated",
      headers: requestHeaders,
    })
    return ok({ backupCodes: result.backupCodes })
  } catch (error) {
    return failure(error)
  }
}

export async function revokeSessionAction(input: unknown): Promise<ActionResult> {
  const { session, limited, requestHeaders } = await guard()
  if (limited) return { ok: false, error: RATE_LIMIT_ERROR }
  const parsed = z.object({ sessionId: z.uuid() }).safeParse(input)
  if (!parsed.success) return invalidInput(parsed.error)
  if (parsed.data.sessionId === session.session.id) {
    return { ok: false, error: "Para sair deste aparelho, use a opção Sair no menu." }
  }

  // Ownership check: only resolves a token for a session of the current user.
  const token = await findOwnSessionToken(session.user.id, parsed.data.sessionId)
  if (!token) return { ok: false, error: "Essa sessão já foi encerrada." }

  try {
    await auth.api.revokeSession({ body: { token }, headers: requestHeaders })
  } catch (error) {
    return failure(error)
  }
  await recordAuditEvent({
    userId: session.user.id,
    event: "session_revoked",
    headers: requestHeaders,
  })
  revalidatePath(SECURITY_PATH)
  return ok(undefined)
}

export async function revokeOtherSessionsAction(): Promise<ActionResult> {
  const { session, limited, requestHeaders } = await guard()
  if (limited) return { ok: false, error: RATE_LIMIT_ERROR }
  try {
    await auth.api.revokeOtherSessions({ headers: requestHeaders })
  } catch (error) {
    return failure(error)
  }
  await recordAuditEvent({
    userId: session.user.id,
    event: "other_sessions_revoked",
    headers: requestHeaders,
  })
  revalidatePath(SECURITY_PATH)
  return ok(undefined)
}

export async function signOutAction() {
  const requestHeaders = await headers()
  const current = await auth.api.getSession({ headers: requestHeaders })
  if (current) {
    await recordAuditEvent({ userId: current.user.id, event: "logout", headers: requestHeaders })
    await auth.api.signOut({ headers: requestHeaders })
  }
  redirect("/entrar")
}
