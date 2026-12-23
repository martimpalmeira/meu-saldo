import { eq, sql } from "drizzle-orm"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { GET, POST } from "@/app/api/lancamentos/route"
import { toJson } from "@/lib/offline/send"
import { OFFLINE_BATCH, type TransactionInput } from "@/lib/validators/transactions"
import { createTransactionAction } from "@/server/actions/transactions"
import { createAccount } from "@/server/data/accounts"
import { createCategory } from "@/server/data/categories"
import { createTransaction, purgeOldClientRequests } from "@/server/data/transactions"
import { db } from "@/server/db"
import { clientRequest, financialAccount, transaction } from "@/server/db/schema"
import { createVerifiedUser, requestHeaders } from "./helpers"
import { current } from "./request-mock"

vi.mock("next/headers", async () => (await import("./request-mock")).nextHeadersMock)
vi.mock("next/cache", () => ({ revalidatePath: () => {} }))

async function person() {
  const created = await createVerifiedUser()
  const userId = created.session.user.id
  const account = await createAccount(userId, {
    name: "Conta",
    type: "checking",
    initialBalanceCents: 0n,
    color: 1,
    icon: "landmark",
    includeInTotal: true,
  })
  const category = await createCategory(userId, {
    name: `Categoria ${crypto.randomUUID().slice(0, 6)}`,
    kind: "expense",
    icon: "utensils",
    color: 1,
    parentId: null,
    budgetGroup: null,
  })
  return { ...created, userId, account, category }
}

type Person = Awaited<ReturnType<typeof person>>

const expense = (p: Person, over: Partial<TransactionInput> = {}) =>
  ({
    type: "expense",
    amountCents: 2590n,
    date: "2026-12-10",
    description: "Padaria",
    notes: null,
    tags: [],
    status: "paid",
    categoryId: p.category.id,
    accountId: p.account.id,
    creditCardId: null,
    installments: 1,
    repeat: null,
    ...over,
  }) as TransactionInput

const entry = (values: unknown, clientId: string = crypto.randomUUID()) => ({ clientId, values })

const post = (body: unknown, headers: Record<string, string> = {}) =>
  POST(
    new Request("http://localhost:3000/api/lancamentos", {
      method: "POST",
      headers: { origin: "http://localhost:3000", host: "localhost:3000", ...headers },
      body: typeof body === "string" ? body : toJson(body),
    }),
  )

const rowsOf = (userId: string) =>
  db.select().from(transaction).where(eq(transaction.userId, userId))

let ana: Person
beforeEach(async () => {
  ana = await person()
  current.headers = requestHeaders(ana.cookie)
})

describe("POST /api/lancamentos (entries made offline)", () => {
  it("saves each entry once, however many times it is sent", async () => {
    const entries = [entry(expense(ana)), entry(expense(ana, { amountCents: 100n }))]
    const first = await post({ userId: ana.userId, entries })
    expect(first.status).toBe(200)
    expect(first.headers.get("cache-control")).toBe("private, no-store")
    const saved = { results: entries.map((e) => ({ clientId: e.clientId, status: "saved" })) }
    expect(await first.json()).toEqual(saved)
    expect(await (await post({ userId: ana.userId, entries })).json()).toEqual(saved)
    const rows = await rowsOf(ana.userId)
    expect(rows.map((r) => r.amountCents).sort()).toEqual([100n, 2590n])
  })

  it("creates one transaction when the same entry arrives twice at the same time", async () => {
    const e = entry(expense(ana))
    const answers = await Promise.all(
      Array.from({ length: 4 }, () => post({ userId: ana.userId, entries: [e] })),
    )
    for (const a of answers) expect((await a.json()).results[0].status).toBe("saved")
    expect(await rowsOf(ana.userId)).toHaveLength(1)
  })

  it("ignores the entry when the form had already saved it (the answer was lost)", async () => {
    const e = entry(expense(ana))
    expect((await createTransactionAction({ ...expense(ana), clientId: e.clientId })).ok).toBe(true)
    await post({ userId: ana.userId, entries: [e] })
    expect(await rowsOf(ana.userId)).toHaveLength(1)
  })

  it("refuses only the bad entry, says why and accepts it once corrected", async () => {
    const [closed] = await db
      .update(financialAccount)
      .set({ archivedAt: new Date() })
      .where(
        eq(
          financialAccount.id,
          (
            await createAccount(ana.userId, {
              name: "Antiga",
              type: "cash",
              initialBalanceCents: 0n,
              color: 2,
              icon: "wallet",
              includeInTotal: true,
            })
          ).id,
        ),
      )
      .returning()
    const archived = entry(expense(ana, { accountId: closed!.id } as Partial<TransactionInput>))
    const malformed = entry({ type: "expense", amountCents: "0" })
    const good = entry(expense(ana))
    const { results } = await (
      await post({ userId: ana.userId, entries: [archived, malformed, good] })
    ).json()
    expect(results.map((r: { status: string }) => r.status)).toEqual([
      "rejected",
      "rejected",
      "saved",
    ])
    for (const r of results.slice(0, 2)) expect(r.error).toMatch(/[a-zà-ú]{3}/i)
    expect(await rowsOf(ana.userId)).toHaveLength(1)

    // The refused id was rolled back with its transaction: the corrected entry can use it.
    const fixed = await post({
      userId: ana.userId,
      entries: [entry(expense(ana), archived.clientId)],
    })
    expect((await fixed.json()).results[0].status).toBe("saved")
    expect(await rowsOf(ana.userId)).toHaveLength(2)
  })

  it("never saves in another account: other user signed in, or another user's ids", async () => {
    const bruno = await person()
    current.headers = requestHeaders(bruno.cookie)
    const other = await post({ userId: ana.userId, entries: [entry(expense(ana))] })
    expect(other.status).toBe(409)
    const stolen = await post({ userId: bruno.userId, entries: [entry(expense(ana))] })
    expect((await stolen.json()).results[0].status).toBe("rejected")
    expect(await rowsOf(ana.userId)).toHaveLength(0)
    expect(await rowsOf(bruno.userId)).toHaveLength(0)
  })

  it("does not mix up two users who happen to send the same id", async () => {
    const bruno = await person()
    const id = crypto.randomUUID()
    await createTransaction(ana.userId, expense(ana), id)
    await createTransaction(bruno.userId, expense(bruno), id)
    expect(await rowsOf(bruno.userId)).toHaveLength(1)
  })

  it("checks origin, session, size and shape before anything else", async () => {
    const body = { userId: ana.userId, entries: [entry(expense(ana))] }
    expect((await post(body, { origin: "https://evil.example" })).status).toBe(403)
    expect((await post("not json")).status).toBe(400)
    expect((await post({ userId: ana.userId, entries: [] })).status).toBe(400)
    const many = Array.from({ length: OFFLINE_BATCH + 1 }, () => entry(expense(ana)))
    expect((await post({ userId: ana.userId, entries: many })).status).toBe(400)
    expect((await post("x".repeat(300_000))).status).toBe(413)
    current.headers = new Headers()
    expect((await post(body)).status).toBe(401)
    expect(await rowsOf(ana.userId)).toHaveLength(0)
  })

  it("limits how often it is called", async () => {
    const body = { userId: ana.userId, entries: [] }
    for (let i = 0; i < 20; i++) expect((await post(body)).status).toBe(400)
    const blocked = await post(body)
    expect(blocked.status).toBe(429)
    expect(Number(blocked.headers.get("retry-after"))).toBeGreaterThan(0)
  })
})

describe("GET /api/lancamentos (form data)", () => {
  it("answers only the signed-in user's data, without balances", async () => {
    const response = await GET()
    expect(response.headers.get("cache-control")).toBe("private, no-store")
    const data = await response.json()
    expect(data.accounts).toEqual([
      { id: ana.account.id, name: "Conta", icon: "landmark", color: 1, archived: false },
    ])
    expect(data.timezone).toBe("America/Sao_Paulo")
    current.headers = new Headers()
    expect((await GET()).status).toBe(401)
  })
})

it("forgets submission ids after 6 months", async () => {
  const [old, recent] = [crypto.randomUUID(), crypto.randomUUID()]
  await createTransaction(ana.userId, expense(ana), old)
  await createTransaction(ana.userId, expense(ana), recent)
  await db
    .update(clientRequest)
    .set({ createdAt: sql`now() - interval '7 months'` })
    .where(eq(clientRequest.clientId, old))
  expect(await purgeOldClientRequests()).toBeGreaterThanOrEqual(1)
  const left = await db.select().from(clientRequest).where(eq(clientRequest.userId, ana.userId))
  expect(left.map((r) => r.clientId)).toEqual([recent])
})
