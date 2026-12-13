import { count, eq } from "drizzle-orm"
import { describe, expect, it, vi } from "vitest"
import { db } from "@/server/db"
import {
  budget,
  category,
  creditCard,
  financialAccount,
  goal,
  recurringRule,
  transaction,
  user,
} from "@/server/db/schema"
import { current } from "./request-mock"
import { createVerifiedUser, requestHeaders } from "./helpers"

vi.mock("next/headers", async () => (await import("./request-mock")).nextHeadersMock)
vi.mock("next/cache", () => ({ revalidatePath: () => {} }))
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`NEXT_REDIRECT:${to}`)
  },
}))

/**
 * Spec 9 / 6.1: authorization in EVERY Server Action. This walks all exported actions, so a new
 * action is covered automatically: no session → refused; malformed input → friendly error and
 * nothing written.
 */
const MODULES = {
  account: () => import("@/server/actions/account"),
  accounts: () => import("@/server/actions/accounts"),
  categories: () => import("@/server/actions/categories"),
  creditCards: () => import("@/server/actions/credit-cards"),
  onboarding: () => import("@/server/actions/onboarding"),
  planning: () => import("@/server/actions/planning"),
  profile: () => import("@/server/actions/profile"),
  recurrences: () => import("@/server/actions/recurrences"),
  security: () => import("@/server/actions/security"),
  transactions: () => import("@/server/actions/transactions"),
}

/** Actions without input (or where every field is optional): nothing malformed to send. */
const NO_INPUT = new Set([
  "finishOnboardingAction",
  "revokeOtherSessionsAction",
  "signOutAction",
  "getTransactionFormDataAction",
  "markNotificationsReadAction",
  "loadTransactionsPageAction",
])

type AnyAction = (input?: unknown) => Promise<unknown>

async function allActions() {
  const out: [string, AnyAction][] = []
  for (const [mod, load] of Object.entries(MODULES)) {
    for (const [name, fn] of Object.entries(await load())) {
      if (typeof fn === "function" && name.endsWith("Action"))
        out.push([`${mod}.${name}`, fn as AnyAction])
    }
  }
  return out
}

const MALFORMED: unknown[] = [
  undefined,
  "x",
  42,
  {
    id: "1 OR 1=1",
    ids: ["../../etc/passwd"],
    amountCents: "9".repeat(40),
    name: "a".repeat(5000),
  },
]

async function rowsOf(userId: string) {
  const tables = {
    budget,
    category,
    creditCard,
    financialAccount,
    goal,
    recurringRule,
    transaction,
  }
  const counts: Record<string, number> = {}
  for (const [name, t] of Object.entries(tables)) {
    const [row] = await db.select({ n: count() }).from(t).where(eq(t.userId, userId))
    counts[name] = row!.n
  }
  return counts
}

describe("every Server Action", () => {
  it("has the full list (sanity check)", async () => {
    expect((await allActions()).length).toBeGreaterThanOrEqual(55)
  })

  it("refuses to run without a session", async () => {
    current.headers = new Headers()
    for (const [name, action] of await allActions()) {
      const outcome = await action({ id: "00000000-0000-7000-8000-000000000000" }).then(
        (r) => ({ resolved: r }),
        (e: unknown) => ({ rejected: e instanceof Error ? e.message : String(e) }),
      )
      if ("rejected" in outcome) {
        expect(outcome.rejected, name).toMatch(/^NEXT_REDIRECT:\/entrar/)
      } else {
        expect(outcome.resolved, name).toMatchObject({ ok: false })
      }
    }
  })

  it("rejects malformed input with a pt-BR message and writes nothing", async () => {
    const created = await createVerifiedUser()
    const userId = created.session.user.id
    current.headers = requestHeaders(created.cookie)
    const before = await rowsOf(userId)
    const [userBefore] = await db.select().from(user).where(eq(user.id, userId))

    for (const [name, action] of await allActions()) {
      if (NO_INPUT.has(name.split(".")[1]!)) continue
      for (const input of MALFORMED) {
        const result = (await action(input)) as { ok: boolean; error?: string }
        expect(result, `${name}(${JSON.stringify(input)?.slice(0, 40)})`).toMatchObject({
          ok: false,
        })
        expect(result.error, name).toMatch(/[a-zà-ú]/i)
        expect(result.error, name).not.toMatch(/stack|sql|zod|undefined|null/i)
      }
    }

    expect(await rowsOf(userId)).toEqual(before)
    const [userAfter] = await db.select().from(user).where(eq(user.id, userId))
    expect(userAfter?.name).toBe(userBefore?.name)
    expect(userAfter?.email).toBe(userBefore?.email)
  })
})
