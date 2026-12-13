import "server-only"

import type { BetterAuthPlugin } from "better-auth"
import { APIError, createAuthMiddleware } from "better-auth/api"
import { runInBackground } from "@/server/background"
import { appUrl, sendEmail } from "@/server/email/send"
import { isUnknownDevice, recordAuditEvent } from "@/server/services/audit"
import { getRequestInfo } from "@/server/security/request-info"

/** Endpoints that create a session when they succeed. */
const SIGN_IN_PATHS = new Set([
  "/sign-in/email",
  "/two-factor/verify-totp",
  "/two-factor/verify-backup-code",
  "/verify-email",
])

const isSignInPath = (path: string) => SIGN_IN_PATHS.has(path) || path.startsWith("/callback/")

async function onSuccessfulSignIn(
  user: { id: string; name: string; email: string },
  headers?: Headers,
) {
  const info = getRequestInfo(headers)
  const unknown = await isUnknownDevice(user.id, info.device)
  await recordAuditEvent({ userId: user.id, event: "login", headers })
  if (unknown) {
    runInBackground(
      sendEmail({
        to: user.email,
        template: "newLogin",
        data: {
          name: user.name,
          when: new Date(),
          device: info.device ?? "Aparelho desconhecido",
          location: info.location,
          securityUrl: `${appUrl()}/configuracoes/seguranca`,
        },
      }),
      "new-login-email",
    )
  }
}

/**
 * Writes login / failed-login events to the audit log.
 * Must be registered AFTER the twoFactor plugin: plugin after-hooks run in order, and the
 * two-factor hook clears `newSession` while the second step is still pending, so a password
 * that is correct but not yet confirmed by 2FA is not logged as a successful login.
 */
export function auditPlugin() {
  return {
    id: "meu-saldo-audit",
    hooks: {
      after: [
        {
          matcher: (ctx) => isSignInPath(ctx.path ?? ""),
          handler: createAuthMiddleware(async (ctx) => {
            const headers = ctx.headers ?? ctx.request?.headers
            const newSession = ctx.context.newSession
            if (newSession) {
              await onSuccessfulSignIn(newSession.user, headers)
              return
            }
            const returned = ctx.context.returned
            if (ctx.path !== "/sign-in/email" || !(returned instanceof APIError)) return
            // Correct password on an unverified e-mail is not a failed attempt.
            if (returned.statusCode === 403) return
            const email = typeof ctx.body?.email === "string" ? ctx.body.email.toLowerCase() : null
            if (!email) return
            const found = await ctx.context.internalAdapter.findUserByEmail(email)
            if (found)
              await recordAuditEvent({ userId: found.user.id, event: "login_failed", headers })
          }),
        },
      ],
    },
  } satisfies BetterAuthPlugin
}
