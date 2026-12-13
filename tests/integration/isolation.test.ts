import { eq } from "drizzle-orm"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { revokeOtherSessionsAction, revokeSessionAction } from "@/server/actions/security"
import { auth } from "@/server/auth"
import { listSecurityEvents } from "@/server/data/audit-log"
import { findOwnSessionToken, listActiveSessions } from "@/server/data/sessions"
import { db } from "@/server/db"
import { session } from "@/server/db/schema"
import { current } from "./request-mock"
import { createVerifiedUser, requestHeaders, signIn } from "./helpers"

// Server Actions read the request through next/headers: point it at the "current" test user.
vi.mock("next/headers", async () => (await import("./request-mock")).nextHeadersMock)
vi.mock("next/cache", () => ({ revalidatePath: () => {} }))
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`NEXT_REDIRECT:${to}`)
  },
}))

async function twoUsers() {
  const a = await createVerifiedUser("Ana")
  const b = await createVerifiedUser("Bruno")
  return { a, b }
}

describe("data isolation between users", () => {
  beforeEach(() => {
    current.headers = new Headers()
  })

  it("lists only the user's own sessions and security events", async () => {
    const { a, b } = await twoUsers()
    const aSessions = await listActiveSessions(a.session.user.id)
    expect(aSessions.length).toBeGreaterThan(0)
    expect(aSessions.map((s) => s.id)).not.toContain(b.session.session.id)

    await vi.waitFor(async () => {
      expect((await listSecurityEvents(b.session.user.id)).length).toBeGreaterThan(0)
    })
    const aEvents = await listSecurityEvents(a.session.user.id, 100)
    const bEvents = await listSecurityEvents(b.session.user.id, 100)
    const bIds = new Set(bEvents.map((e) => e.id))
    expect(aEvents.some((e) => bIds.has(e.id))).toBe(false)
  })

  it("never resolves another user's session token", async () => {
    const { a, b } = await twoUsers()
    expect(await findOwnSessionToken(a.session.user.id, b.session.session.id)).toBeNull()
    expect(await findOwnSessionToken(b.session.user.id, b.session.session.id)).toBeTruthy()
  })

  it("does not let a user revoke someone else's session", async () => {
    const { a, b } = await twoUsers()
    current.headers = requestHeaders(a.cookie)
    const result = await revokeSessionAction({ sessionId: b.session.session.id })
    expect(result.ok).toBe(false)
    expect(await auth.api.getSession({ headers: requestHeaders(b.cookie) })).not.toBeNull()
  })

  it("revokes the user's own other session", async () => {
    const { a } = await twoUsers()
    const second = await signIn(a.email)
    const secondSession = await auth.api.getSession({ headers: requestHeaders(second.cookie) })

    current.headers = requestHeaders(a.cookie)
    const result = await revokeSessionAction({ sessionId: secondSession!.session.id })
    expect(result).toEqual({ ok: true, data: undefined })
    expect(await auth.api.getSession({ headers: requestHeaders(second.cookie) })).toBeNull()
    expect(await auth.api.getSession({ headers: requestHeaders(a.cookie) })).not.toBeNull()
  })

  it("'sign out everywhere else' keeps only the current session", async () => {
    const { a, b } = await twoUsers()
    await signIn(a.email)
    await signIn(a.email)
    current.headers = requestHeaders(a.cookie)
    expect((await revokeOtherSessionsAction()).ok).toBe(true)

    const left = await db
      .select({ id: session.id })
      .from(session)
      .where(eq(session.userId, a.session.user.id))
    expect(left.map((s) => s.id)).toEqual([a.session.session.id])
    // Other users are untouched.
    expect(await auth.api.getSession({ headers: requestHeaders(b.cookie) })).not.toBeNull()
  })

  it("rejects actions without a session", async () => {
    await expect(revokeOtherSessionsAction()).rejects.toThrow("NEXT_REDIRECT:/entrar")
  })

  it("validates input before touching the database", async () => {
    const { a } = await twoUsers()
    current.headers = requestHeaders(a.cookie)
    const result = await revokeSessionAction({ sessionId: "1; DROP TABLE session" })
    expect(result.ok).toBe(false)
  })
})
