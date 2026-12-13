import { eq } from "drizzle-orm"
import { beforeEach, describe, expect, it, vi } from "vitest"
import {
  finishOnboardingAction,
  saveAccountStepAction,
  saveCardStepAction,
  saveCategoriesStepAction,
  saveIncomeStepAction,
  saveNameStepAction,
  skipStepAction,
} from "@/server/actions/onboarding"
import {
  requestEmailChangeAction,
  saveThemeAction,
  updatePreferencesAction,
  updateProfileAction,
} from "@/server/actions/profile"
import { auth } from "@/server/auth"
import { listSecurityEvents } from "@/server/data/audit-log"
import { listCategories } from "@/server/data/categories"
import { listCreditCards } from "@/server/data/credit-cards"
import { db } from "@/server/db"
import { userPreferences } from "@/server/db/schema"
import { createVerifiedUser, requestHeaders, uniqueEmail, waitForMail } from "./helpers"
import { current } from "./request-mock"

vi.mock("next/headers", async () => (await import("./request-mock")).nextHeadersMock)
vi.mock("next/cache", () => ({ revalidatePath: () => {} }))
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`NEXT_REDIRECT:${to}`)
  },
}))

async function prefsOf(userId: string) {
  const [row] = await db.select().from(userPreferences).where(eq(userPreferences.userId, userId))
  return row!
}

async function signedInUser(name = "Carla") {
  const user = await createVerifiedUser(name)
  current.headers = requestHeaders(user.cookie)
  await vi.waitFor(async () => {
    expect((await listCategories(user.session.user.id)).length).toBeGreaterThan(0)
  })
  return user
}

describe("onboarding", () => {
  beforeEach(() => {
    current.headers = new Headers()
  })

  it("walks through every step and finishes on /inicio", async () => {
    const { session } = await signedInUser()
    const userId = session.user.id

    expect((await saveNameStepAction({ name: "Carla Souza" })).ok).toBe(true)
    const fresh = await auth.api.getSession({ headers: current.headers })
    expect(fresh?.user.name).toBe("Carla Souza")

    const acc = await saveAccountStepAction({
      name: "Nubank",
      type: "checking",
      initialBalanceCents: 123456n,
      color: 2,
      icon: "landmark",
      includeInTotal: true,
    })
    expect(acc.ok).toBe(true)
    if (!acc.ok) return

    expect(
      (
        await saveCardStepAction({
          name: "Roxinho",
          limitCents: 500000n,
          closingDay: 31,
          dueDay: 7,
          defaultPaymentAccountId: acc.data.id,
          color: 2,
          icon: "creditCard",
        })
      ).ok,
    ).toBe(true)
    expect((await listCreditCards(userId))[0]).toMatchObject({ closingDay: 31, dueDay: 7 })

    const pets = (await listCategories(userId)).find((c) => c.name === "Pets")!
    expect((await saveCategoriesStepAction({ archiveIds: [pets.id] })).ok).toBe(true)
    expect((await listCategories(userId)).some((c) => c.id === pets.id)).toBe(false)

    expect((await saveIncomeStepAction({ monthlyIncomeCents: 450000n })).ok).toBe(true)
    expect(await prefsOf(userId)).toMatchObject({ onboardingStep: 5, monthlyIncomeCents: 450000n })

    await expect(finishOnboardingAction()).rejects.toThrow("NEXT_REDIRECT:/inicio")
    expect((await prefsOf(userId)).onboardingCompletedAt).toBeInstanceOf(Date)
  })

  it("lets the user skip steps and keeps the progress", async () => {
    const { session } = await signedInUser()
    expect((await skipStepAction({ step: 3 })).ok).toBe(true)
    expect((await skipStepAction({ step: 9 })).ok).toBe(false)
    expect((await prefsOf(session.user.id)).onboardingStep).toBe(3)
  })

  it("validates the step data", async () => {
    await signedInUser()
    expect((await saveNameStepAction({ name: "" })).ok).toBe(false)
    expect((await saveIncomeStepAction({ monthlyIncomeCents: -5n })).ok).toBe(false)
    const badCard = await saveCardStepAction({
      name: "X",
      limitCents: 0n,
      closingDay: 40,
      dueDay: 1,
      defaultPaymentAccountId: null,
      color: 1,
      icon: "creditCard",
    })
    expect(badCard.ok).toBe(false)
  })
})

describe("profile and preferences", () => {
  beforeEach(() => {
    current.headers = new Headers()
  })

  it("updates name, preferences and theme", async () => {
    const { session } = await signedInUser()
    expect((await updateProfileAction({ name: "Carla S." })).ok).toBe(true)
    expect(
      (await updatePreferencesAction({ timezone: "America/Manaus", weekStartsOn: 1 })).ok,
    ).toBe(true)
    expect((await saveThemeAction({ theme: "dark" })).ok).toBe(true)
    expect(await prefsOf(session.user.id)).toMatchObject({
      timezone: "America/Manaus",
      weekStartsOn: 1,
      theme: "dark",
    })
    expect((await updatePreferencesAction({ timezone: "Lua/Base", weekStartsOn: 1 })).ok).toBe(
      false,
    )
  })

  it("sends the e-mail change confirmation to the current address", async () => {
    const { email, session } = await signedInUser()
    const newEmail = uniqueEmail("novo")
    expect((await requestEmailChangeAction({ newEmail: email })).ok).toBe(false)
    expect((await requestEmailChangeAction({ newEmail })).ok).toBe(true)

    const first = await waitForMail(email, "confirmEmailChange")
    expect(first.data.newEmail).toBe(newEmail)
    // Old address confirms -> a verification link goes to the new address.
    await auth.handler(new Request(String(first.data.url), { headers: current.headers }))
    const second = await waitForMail(newEmail, "confirmNewEmail")
    await auth.handler(new Request(String(second.data.url), { headers: current.headers }))

    const after = await auth.api.getSession({
      headers: current.headers,
      query: { disableCookieCache: true },
    })
    expect(after?.user.email).toBe(newEmail)
    const events = await listSecurityEvents(session.user.id, 50)
    expect(events.some((e) => e.event === "email_change_requested")).toBe(true)
  })
})
