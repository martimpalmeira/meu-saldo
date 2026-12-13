import { and, eq, isNull, sql } from "drizzle-orm"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { deleteAccountAction } from "@/server/actions/account"
import { confirmTwoFactorAction, startTwoFactorSetupAction } from "@/server/actions/security"
import { auth } from "@/server/auth"
import { createAccount } from "@/server/data/accounts"
import { createTransaction } from "@/server/data/transactions"
import { db } from "@/server/db"
import {
  account,
  auditLog,
  category,
  financialAccount,
  session,
  transaction,
  user,
  userPreferences,
} from "@/server/db/schema"
import { totp } from "../helpers/totp"
import { current } from "./request-mock"
import { cookieHeader, createVerifiedUser, PASSWORD, requestHeaders, signIn } from "./helpers"

vi.mock("next/headers", async () => (await import("./request-mock")).nextHeadersMock)
vi.mock("next/cache", () => ({ revalidatePath: () => {} }))
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`NEXT_REDIRECT:${to}`)
  },
}))

/** A user with an account and an expense, signed in as the "current" request. */
async function userWithData() {
  const created = await createVerifiedUser()
  const userId = created.session.user.id
  current.headers = requestHeaders(created.cookie)
  const acc = await createAccount(userId, {
    name: "Banco",
    type: "checking",
    initialBalanceCents: 100000n,
    color: 1,
    icon: "landmark",
    includeInTotal: true,
  })
  const [food] = await db
    .select({ id: category.id })
    .from(category)
    .where(and(eq(category.userId, userId), eq(category.kind, "expense")))
    .limit(1)
  await createTransaction(userId, {
    type: "expense",
    amountCents: 4500n,
    date: "2026-12-01",
    description: "Mercado",
    notes: null,
    categoryId: food!.id,
    accountId: acc.id,
    creditCardId: null,
    installments: 1,
    repeat: null,
    status: "paid",
    tags: [],
  })
  return { ...created, userId }
}

async function rowsOf(userId: string) {
  const count = async (table: typeof financialAccount | typeof transaction | typeof category) =>
    (
      await db
        .select({ n: sql<number>`count(*)::int` })
        .from(table)
        .where(eq(table.userId, userId))
    )[0]!.n
  const [u] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(user)
    .where(eq(user.id, userId))
  const [s] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(session)
    .where(eq(session.userId, userId))
  const [p] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(userPreferences)
    .where(eq(userPreferences.userId, userId))
  return {
    user: u!.n,
    sessions: s!.n,
    preferences: p!.n,
    accounts: await count(financialAccount),
    transactions: await count(transaction),
    categories: await count(category),
  }
}

const deletedEvents = async () =>
  (
    await db
      .select({ n: sql<number>`count(*)::int` })
      .from(auditLog)
      .where(and(eq(auditLog.event, "account_deleted"), isNull(auditLog.userId)))
  )[0]!.n

describe("delete account (spec 7.12 / LGPD)", () => {
  beforeEach(() => {
    current.headers = new Headers()
  })

  it("needs EXCLUIR and the right password; then deletes everything and only that user", async () => {
    const someoneElse = await userWithData()
    const me = await userWithData()
    const before = await deletedEvents()

    expect(await deleteAccountAction({ confirmation: "apagar", password: PASSWORD })).toEqual({
      ok: false,
      error: "Digite EXCLUIR para confirmar.",
    })
    expect(await deleteAccountAction({ confirmation: "EXCLUIR" })).toMatchObject({ ok: false })
    expect(
      await deleteAccountAction({ confirmation: "EXCLUIR", password: "senha errada" }),
    ).toEqual({ ok: false, error: "Senha incorreta." })
    expect((await rowsOf(me.userId)).transactions).toBe(1)

    await expect(
      deleteAccountAction({ confirmation: "excluir", password: PASSWORD }),
    ).rejects.toThrow("NEXT_REDIRECT:/conta-excluida")
    expect(await rowsOf(me.userId)).toEqual({
      user: 0,
      sessions: 0,
      preferences: 0,
      accounts: 0,
      transactions: 0,
      categories: 0,
    })
    // The record of the deletion survives, without any link to the person.
    expect(await deletedEvents()).toBe(before + 1)
    const other = await rowsOf(someoneElse.userId)
    expect(other).toMatchObject({ user: 1, accounts: 1, transactions: 1 })
    expect(other.categories).toBeGreaterThan(0)
  })

  it("with 2FA on, also asks for a code (authenticator or backup code)", async () => {
    const me = await userWithData()
    const setup = await startTwoFactorSetupAction({ password: PASSWORD })
    if (!setup.ok) throw new Error(setup.error)
    expect((await confirmTwoFactorAction({ code: totp(setup.data.secret) })).ok).toBe(true)
    // Enabling rotates the session: sign in again through the 2FA challenge.
    const first = await signIn(me.email)
    const verified = await auth.api.verifyTOTP({
      body: { code: totp(setup.data.secret) },
      headers: requestHeaders(first.cookie),
      asResponse: true,
    })
    current.headers = requestHeaders(cookieHeader(verified, first.cookie))

    expect(await deleteAccountAction({ confirmation: "EXCLUIR", password: PASSWORD })).toEqual({
      ok: false,
      error: "Digite o código do app autenticador ou um código de backup.",
    })
    expect(
      await deleteAccountAction({ confirmation: "EXCLUIR", password: PASSWORD, code: "000000" }),
    ).toMatchObject({ ok: false, error: expect.stringMatching(/Código inválido/) })
    expect((await rowsOf(me.userId)).user).toBe(1)

    await expect(
      deleteAccountAction({
        confirmation: "EXCLUIR",
        password: PASSWORD,
        code: setup.data.backupCodes[0],
      }),
    ).rejects.toThrow("NEXT_REDIRECT:/conta-excluida")
    expect((await rowsOf(me.userId)).user).toBe(0)
  })

  it("Google-only accounts (no password) need a recent sign-in", async () => {
    const me = await userWithData()
    await db.delete(account).where(eq(account.userId, me.userId))
    await db
      .update(session)
      .set({ createdAt: new Date(Date.now() - 60 * 60_000) })
      .where(eq(session.userId, me.userId))
    expect(await deleteAccountAction({ confirmation: "EXCLUIR" })).toEqual({
      ok: false,
      error: "Por segurança, entre de novo com o Google e depois exclua a conta.",
    })

    await db.update(session).set({ createdAt: new Date() }).where(eq(session.userId, me.userId))
    await expect(deleteAccountAction({ confirmation: "EXCLUIR" })).rejects.toThrow(
      "NEXT_REDIRECT:/conta-excluida",
    )
    expect((await rowsOf(me.userId)).user).toBe(0)
  })

  it("refuses without a session", async () => {
    await expect(deleteAccountAction({ confirmation: "EXCLUIR" })).rejects.toThrow(
      "NEXT_REDIRECT:/entrar",
    )
  })
})
