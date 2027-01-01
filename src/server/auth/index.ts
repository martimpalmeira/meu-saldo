import "server-only"

import { betterAuth } from "better-auth"
import { drizzleAdapter } from "better-auth/adapters/drizzle"
import { nextCookies } from "better-auth/next-js"
import { haveIBeenPwned, twoFactor } from "better-auth/plugins"
import { and, eq } from "drizzle-orm"
import { v7 as uuidv7 } from "uuid"
import { env } from "@/lib/env"
import { runInBackground } from "@/server/background"
import { db } from "@/server/db"
import * as schema from "@/server/db/schema"
import { appUrl, sendEmail } from "@/server/email/send"
import { consumeRateLimit } from "@/server/security/rate-limit"
import { getApproxLocation } from "@/server/security/request-info"
import { recordAuditEvent } from "@/server/services/audit"
import { ensureUserDefaults } from "@/server/services/user-defaults"
import { auditPlugin } from "./audit-plugin"
import { AUTH_RATE_LIMITS, PASSWORD_MAX, PASSWORD_MIN } from "./config"

const googleEnabled = !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET)
const baseURL = appUrl()

/** Links sent by a sign-in attempt have no destination ("/"): they end on the confirmed page. */
function withConfirmedPage(url: string) {
  const link = new URL(url)
  if (link.searchParams.get("callbackURL") === "/") {
    link.searchParams.set("callbackURL", "/verificar-email/confirmado")
  }
  return link.toString()
}

export const auth = betterAuth({
  appName: "Meu Saldo",
  baseURL,
  secret: env.BETTER_AUTH_SECRET,
  trustedOrigins: [baseURL],
  telemetry: { enabled: false },

  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user: schema.user,
      session: schema.session,
      account: schema.account,
      verification: schema.verification,
      twoFactor: schema.twoFactor,
    },
    transaction: true,
  }),

  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    autoSignIn: false,
    minPasswordLength: PASSWORD_MIN,
    maxPasswordLength: PASSWORD_MAX,
    resetPasswordTokenExpiresIn: 60 * 60,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => {
      runInBackground(
        sendEmail({ to: user.email, template: "resetPassword", data: { name: user.name, url } }),
        "reset-password-email",
      )
    },
    onPasswordReset: async ({ user }, request) => {
      await recordAuditEvent({
        userId: user.id,
        event: "password_reset",
        headers: request?.headers,
      })
      runInBackground(
        sendEmail({
          to: user.email,
          template: "passwordChanged",
          data: { name: user.name, when: new Date(), supportUrl: `${baseURL}/esqueci-senha` },
        }),
        "password-changed-email",
      )
    },
    // Sign-up answers the same way whether or not the e-mail exists (no account enumeration);
    // the real owner gets a heads-up instead.
    onExistingUserSignUp: async ({ user }) => {
      runInBackground(
        sendEmail({
          to: user.email,
          template: "existingAccount",
          data: { name: user.name, url: `${baseURL}/entrar` },
        }),
        "existing-account-email",
      )
    },
  },

  emailVerification: {
    sendOnSignUp: true,
    sendOnSignIn: true,
    autoSignInAfterVerification: true,
    expiresIn: 60 * 60,
    sendVerificationEmail: async ({ user, url }) => {
      // An already verified user receiving this is in the 2nd step of an e-mail change.
      runInBackground(
        user.emailVerified
          ? sendEmail({
              to: user.email,
              template: "confirmNewEmail",
              data: { name: user.name, url },
            })
          : sendEmail({
              to: user.email,
              template: "verifyEmail",
              data: { name: user.name, url: withConfirmedPage(url) },
            }),
        "verify-email",
      )
    },
    afterEmailVerification: async (user, request) => {
      await recordAuditEvent({
        userId: user.id,
        event: "email_verified",
        headers: request?.headers,
      })
    },
  },

  socialProviders: googleEnabled
    ? {
        google: {
          clientId: env.GOOGLE_CLIENT_ID!,
          clientSecret: env.GOOGLE_CLIENT_SECRET!,
          prompt: "select_account",
        },
      }
    : {},

  user: {
    // E-mail change (spec 7.12): confirm from the CURRENT address first, then verify the new one.
    changeEmail: {
      enabled: true,
      sendChangeEmailConfirmation: async ({ user, newEmail, url }) => {
        runInBackground(
          sendEmail({
            to: user.email,
            template: "confirmEmailChange",
            data: { name: user.name, newEmail, url },
          }),
          "confirm-email-change",
        )
      },
    },
  },

  account: {
    accountLinking: { enabled: true, trustedProviders: ["google"] },
  },

  session: {
    expiresIn: 60 * 60 * 24 * 14, // 14 days
    updateAge: 60 * 60 * 24, // renewed at most once a day while in use
    freshAge: 60 * 60 * 24,
    additionalFields: {
      location: { type: "string", required: false, input: false },
    },
  },

  rateLimit: {
    enabled: true,
    window: 60,
    max: 100,
    customRules: AUTH_RATE_LIMITS,
    customStorage: {
      consume: (key, rule) => consumeRateLimit(`auth:${key}`, rule),
    },
  },

  databaseHooks: {
    user: {
      create: {
        // Runs after the sign-up transaction commits. If it fails, the onboarding page
        // calls ensureUserDefaults again, so the user is never left without categories.
        after: async (created) => {
          try {
            await ensureUserDefaults(created.id)
          } catch (error) {
            console.error(
              "[auth] default categories failed:",
              error instanceof Error ? error.name : "unknown",
            )
          }
        },
      },
    },
    session: {
      create: {
        before: async (session, ctx) => {
          const headers = ctx?.headers ?? ctx?.request?.headers
          return { data: { ...session, location: headers ? getApproxLocation(headers) : null } }
        },
      },
    },
    account: {
      create: {
        // Pre-account-takeover protection: if someone registered this e-mail with a password but
        // never confirmed it, and the real owner now signs in with Google, drop that unconfirmed
        // password so the squatter cannot use it after the e-mail becomes verified.
        before: async (account) => {
          if (account.providerId === "credential") return
          const [owner] = await db
            .select({ emailVerified: schema.user.emailVerified })
            .from(schema.user)
            .where(eq(schema.user.id, account.userId))
          if (owner && !owner.emailVerified) {
            await db
              .delete(schema.account)
              .where(
                and(
                  eq(schema.account.userId, account.userId),
                  eq(schema.account.providerId, "credential"),
                ),
              )
            await db.delete(schema.session).where(eq(schema.session.userId, account.userId))
          }
        },
      },
    },
  },

  advanced: {
    database: { generateId: () => uuidv7() },
    ipAddress: { ipAddressHeaders: ["x-vercel-forwarded-for", "x-forwarded-for"] },
    defaultCookieAttributes: { httpOnly: true, sameSite: "lax" },
  },

  plugins: [
    twoFactor({
      issuer: "Meu Saldo",
      backupCodeOptions: { amount: 10, length: 10 },
    }),
    haveIBeenPwned({
      enabled: !env.AUTH_DISABLE_HIBP,
      customPasswordCompromisedMessage:
        "Essa senha já apareceu em vazamentos de dados na internet. Escolha outra, por segurança.",
    }),
    // Must come after twoFactor (see audit-plugin.ts) and before nextCookies.
    auditPlugin(),
    // Must be the last plugin.
    nextCookies(),
  ],
})

export type Session = typeof auth.$Infer.Session
export const isGoogleEnabled = googleEnabled
