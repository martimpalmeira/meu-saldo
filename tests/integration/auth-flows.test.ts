import { and, eq } from "drizzle-orm"
import { describe, expect, it } from "vitest"
import { auth } from "@/server/auth"
import { db } from "@/server/db"
import { account, auditLog, session, user } from "@/server/db/schema"
import { secretFromUri, totp } from "../helpers/totp"
import {
  cookieHeader,
  createVerifiedUser,
  PASSWORD,
  requestHeaders,
  signIn,
  uniqueEmail,
  waitForMail,
} from "./helpers"
import { outbox } from "./setup"

async function enableTotp(cookie: string) {
  const result = await auth.api.enableTwoFactor({
    body: { password: PASSWORD },
    headers: requestHeaders(cookie),
  })
  if (result.method !== "totp") throw new Error("expected TOTP setup")
  return result
}

async function events(userId: string) {
  const rows = await db
    .select({ event: auditLog.event })
    .from(auditLog)
    .where(eq(auditLog.userId, userId))
  return rows.map((r) => r.event)
}

describe("sign-up and e-mail verification", () => {
  it("blocks sign-in until the e-mail is confirmed, then signs in", async () => {
    const email = uniqueEmail()
    await auth.api.signUpEmail({
      body: { name: "Bia", email, password: PASSWORD },
      headers: requestHeaders(),
    })
    await waitForMail(email, "verifyEmail")

    outbox.length = 0
    const before = await signIn(email)
    expect(before.res.status).toBe(403)
    expect(before.cookie).not.toMatch(/session_token/)
    // The attempt sends the link again; it ends on the "confirmed" page.
    const again = await waitForMail(email, "verifyEmail")
    expect(new URL(String(again.data.url)).searchParams.get("callbackURL")).toBe(
      "/verificar-email/confirmado",
    )

    const { session: verified } = await createVerifiedUserFromExisting(email)
    expect(verified.user.emailVerified).toBe(true)

    const after = await signIn(email)
    expect(after.res.status).toBe(200)
    // Nothing for the client to follow: the sign-in form decides where to go.
    expect(after.body.redirect).toBe(false)
    const current = await auth.api.getSession({ headers: requestHeaders(after.cookie) })
    expect(current?.user.email).toBe(email)
    await expect
      .poll(() => events(current!.user.id))
      .toEqual(expect.arrayContaining(["email_verified", "login"]))
  })

  it("answers sign-up for an existing e-mail the same way and warns the owner", async () => {
    const { email } = await createVerifiedUser()
    outbox.length = 0
    const res = await auth.api.signUpEmail({
      body: { name: "Intruso", email, password: "outra senha qualquer 9" },
      headers: requestHeaders(),
      asResponse: true,
    })
    expect(res.status).toBe(200)
    await waitForMail(email, "existingAccount")
    expect(outbox.some((m) => m.template === "verifyEmail")).toBe(false)
  })
})

/** Re-sends verification for an existing unverified account and follows the link. */
async function createVerifiedUserFromExisting(email: string) {
  const mail = await waitForMail(email, "verifyEmail")
  const res = await auth.handler(new Request(String(mail.data.url), { headers: requestHeaders() }))
  const cookie = cookieHeader(res)
  const current = await auth.api.getSession({ headers: requestHeaders(cookie) })
  if (!current) throw new Error("not signed in after verification")
  return { session: current, cookie }
}

describe("sign-in", () => {
  it("rejects a wrong password with a generic error and records the failed attempt", async () => {
    const { email, session: s } = await createVerifiedUser()
    const { res, body } = await signIn(email, "senha errada demais")
    expect(res.status).toBe(401)
    expect(body.code).toBe("INVALID_EMAIL_OR_PASSWORD")
    await expect.poll(() => events(s.user.id)).toContain("login_failed")
  })

  it("gives the same error for an e-mail that does not exist", async () => {
    const { res, body } = await signIn(uniqueEmail("ninguem"), "qualquer senha 123")
    expect(res.status).toBe(401)
    expect(body.code).toBe("INVALID_EMAIL_OR_PASSWORD")
  })

  it("blocks excessive sign-in attempts from the same IP", async () => {
    const email = uniqueEmail()
    const statuses: number[] = []
    for (let i = 0; i < 7; i++) {
      const res = await auth.handler(
        new Request("http://localhost:3000/api/auth/sign-in/email", {
          method: "POST",
          headers: (() => {
            const h = requestHeaders("", "198.51.100.77")
            h.set("content-type", "application/json")
            return h
          })(),
          body: JSON.stringify({ email, password: "tentativa errada 1" }),
        }),
      )
      statuses.push(res.status)
    }
    expect(statuses.slice(0, 5).every((s) => s === 401)).toBe(true)
    expect(statuses.at(-1)).toBe(429)
  })
})

describe("two-factor authentication", () => {
  it("enables TOTP and then requires the code at sign-in", async () => {
    const { email, cookie } = await createVerifiedUser()

    const enabled = await enableTotp(cookie)
    expect(enabled.backupCodes).toHaveLength(10)
    const secret = secretFromUri(enabled.totpURI)
    await auth.api.verifyTOTP({ body: { code: totp(secret) }, headers: requestHeaders(cookie) })

    const [row] = await db
      .select({ on: user.twoFactorEnabled })
      .from(user)
      .where(eq(user.email, email))
    expect(row?.on).toBe(true)

    // Password alone no longer creates a session.
    const first = await signIn(email)
    expect(first.body.twoFactorRedirect).toBe(true)
    expect(await auth.api.getSession({ headers: requestHeaders(first.cookie) })).toBeNull()

    // Wrong code fails, right code signs in.
    const wrong = await auth.api.verifyTOTP({
      body: { code: "000000" },
      headers: requestHeaders(first.cookie),
      asResponse: true,
    })
    expect(wrong.status).toBe(401)

    const ok = await auth.api.verifyTOTP({
      body: { code: totp(secret) },
      headers: requestHeaders(first.cookie),
      asResponse: true,
    })
    expect(ok.status).toBe(200)
    const current = await auth.api.getSession({
      headers: requestHeaders(cookieHeader(ok, first.cookie)),
    })
    expect(current?.user.email).toBe(email)
  })

  it("accepts a backup code only once", async () => {
    const { email, cookie } = await createVerifiedUser()
    const enabled = await enableTotp(cookie)
    await auth.api.verifyTOTP({
      body: { code: totp(secretFromUri(enabled.totpURI)) },
      headers: requestHeaders(cookie),
    })
    const code = enabled.backupCodes[0]!

    const first = await signIn(email)
    const used = await auth.api.verifyBackupCode({
      body: { code },
      headers: requestHeaders(first.cookie),
      asResponse: true,
    })
    expect(used.status).toBe(200)

    const second = await signIn(email)
    const reused = await auth.api.verifyBackupCode({
      body: { code },
      headers: requestHeaders(second.cookie),
      asResponse: true,
    })
    expect(reused.status).toBe(401)
  })
})

describe("password reset", () => {
  it("resets with the e-mailed token, revokes every session and notifies the user", async () => {
    const { email, cookie, session: s } = await createVerifiedUser()
    await auth.api.requestPasswordReset({
      body: { email, redirectTo: "/redefinir-senha" },
      headers: requestHeaders(),
    })
    const mail = await waitForMail(email, "resetPassword")
    const link = await auth.handler(
      new Request(String(mail.data.url), { headers: requestHeaders() }),
    )
    const token = new URL(link.headers.get("location")!, "http://localhost:3000").searchParams.get(
      "token",
    )
    expect(token).toBeTruthy()

    const newPassword = "nova frase secreta 2026!"
    await auth.api.resetPassword({
      body: { token: token!, newPassword },
      headers: requestHeaders(),
    })

    expect(await auth.api.getSession({ headers: requestHeaders(cookie) })).toBeNull()
    expect((await signIn(email)).res.status).toBe(401)
    expect((await signIn(email, newPassword)).res.status).toBe(200)
    await waitForMail(email, "passwordChanged")
    await expect.poll(() => events(s.user.id)).toContain("password_reset")
  })

  it("does not reveal whether an e-mail has an account", async () => {
    const res = await auth.api.requestPasswordReset({
      body: { email: uniqueEmail("ninguem"), redirectTo: "/redefinir-senha" },
      headers: requestHeaders(),
      asResponse: true,
    })
    expect(res.status).toBe(200)
    expect(outbox).toHaveLength(0)
  })
})

describe("pre-account-takeover protection", () => {
  it("drops an unconfirmed password when the owner links Google", async () => {
    const email = uniqueEmail()
    await auth.api.signUpEmail({
      body: { name: "Squatter", email, password: PASSWORD },
      headers: requestHeaders(),
    })
    const [u] = await db.select({ id: user.id }).from(user).where(eq(user.email, email))
    const ctx = await auth.$context
    await ctx.internalAdapter.linkAccount({
      userId: u!.id,
      providerId: "google",
      accountId: `google-${Date.now()}`,
    })
    const credential = await db
      .select()
      .from(account)
      .where(and(eq(account.userId, u!.id), eq(account.providerId, "credential")))
    expect(credential).toHaveLength(0)
    const sessions = await db.select().from(session).where(eq(session.userId, u!.id))
    expect(sessions).toHaveLength(0)
  })
})
