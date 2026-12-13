import { eq } from "drizzle-orm"
import { beforeEach, describe, expect, it, vi } from "vitest"
import {
  changePasswordAction,
  confirmTwoFactorAction,
  disableTwoFactorAction,
  startTwoFactorSetupAction,
} from "@/server/actions/security"
import { auth } from "@/server/auth"
import { db } from "@/server/db"
import { auditLog } from "@/server/db/schema"
import { totp } from "../helpers/totp"
import { current } from "./request-mock"
import {
  cookieHeader,
  createVerifiedUser,
  PASSWORD,
  requestHeaders,
  signIn,
  waitForMail,
} from "./helpers"

// Server Actions read the request through next/headers: point it at the "current" test user.
vi.mock("next/headers", async () => (await import("./request-mock")).nextHeadersMock)
vi.mock("next/cache", () => ({ revalidatePath: () => {} }))
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`NEXT_REDIRECT:${to}`)
  },
}))

async function events(userId: string) {
  const rows = await db
    .select({ event: auditLog.event })
    .from(auditLog)
    .where(eq(auditLog.userId, userId))
  return rows.map((r) => r.event)
}

describe("security actions", () => {
  beforeEach(() => {
    current.headers = new Headers()
  })

  it("changes the password, signs out other devices, audits and notifies", async () => {
    const { email, cookie, session } = await createVerifiedUser()
    const other = await signIn(email)
    current.headers = requestHeaders(cookie)

    const wrong = await changePasswordAction({
      currentPassword: "não é a senha",
      newPassword: "nova frase longa 77!",
      confirm: "nova frase longa 77!",
    })
    expect(wrong).toMatchObject({ ok: false, error: "Senha incorreta. Confira e tente de novo." })

    const result = await changePasswordAction({
      currentPassword: PASSWORD,
      newPassword: "nova frase longa 77!",
      confirm: "nova frase longa 77!",
    })
    expect(result.ok).toBe(true)
    expect(await auth.api.getSession({ headers: requestHeaders(other.cookie) })).toBeNull()
    expect((await signIn(email, "nova frase longa 77!")).res.status).toBe(200)
    expect(await events(session.user.id)).toContain("password_changed")
    await waitForMail(email, "passwordChanged")
  })

  it("rejects invalid input with field messages", async () => {
    const { cookie } = await createVerifiedUser()
    current.headers = requestHeaders(cookie)
    const result = await changePasswordAction({
      currentPassword: "",
      newPassword: "curta",
      confirm: "x",
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.fieldErrors?.newPassword?.[0]).toMatch(/8 caracteres/)
  })

  it("enables 2FA with a server-rendered QR code and disables it with the password", async () => {
    const { email, cookie, session } = await createVerifiedUser()
    current.headers = requestHeaders(cookie)

    const setup = await startTwoFactorSetupAction({ password: PASSWORD })
    if (!setup.ok) throw new Error(setup.error)
    expect(setup.data.qrCodeDataUrl).toMatch(/^data:image\/png;base64,/)
    expect(setup.data.backupCodes).toHaveLength(10)

    expect((await confirmTwoFactorAction({ code: "12345" })).ok).toBe(false)
    expect((await confirmTwoFactorAction({ code: totp(setup.data.secret) })).ok).toBe(true)
    expect(await events(session.user.id)).toContain("two_factor_enabled")

    // Enabling rotates the session: continue with a fresh one (2FA now required).
    const first = await signIn(email)
    const verified = await auth.api.verifyTOTP({
      body: { code: totp(setup.data.secret) },
      headers: requestHeaders(first.cookie),
      asResponse: true,
    })
    current.headers = requestHeaders(cookieHeader(verified, first.cookie))

    expect((await disableTwoFactorAction({ password: "errada" })).ok).toBe(false)
    expect((await disableTwoFactorAction({ password: PASSWORD })).ok).toBe(true)
    expect(await events(session.user.id)).toContain("two_factor_disabled")
    await waitForMail(email, "twoFactorDisabled")
  })
})
