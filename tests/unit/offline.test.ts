import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { draftFromInput, newDraft } from "@/components/transactions/transaction-draft"
import { callAction, OFFLINE_ERROR, UNREACHABLE_ERROR } from "@/lib/offline/call-action"
import {
  addWaiting,
  correctWaiting,
  createOrWait,
  discardWaiting,
  newClientId,
  sendNow,
  startOutbox,
} from "@/lib/offline/outbox"
import type { OfflineFormData, WaitingEntry } from "@/lib/offline/protocol"
import { offlineScripts } from "@/lib/offline/scripts"
import { sendWaiting, toJson } from "@/lib/offline/send"
import { type TransactionInput, transactionInputSchema } from "@/lib/validators/transactions"

const store = vi.hoisted(() => new Map<string, WaitingEntry>())
const storage = vi.hoisted(() => ({ broken: false }))
const create = vi.hoisted(() => vi.fn())

vi.mock("@/lib/offline/storage", () => ({
  listEntries: async (userId: string) =>
    [...store.values()]
      .filter((e) => e.userId === userId)
      .sort((a, b) => a.createdAt - b.createdAt),
  putEntry: async (e: WaitingEntry) => {
    if (storage.broken) throw new Error("blocked")
    store.set(e.clientId, e)
  },
  getEntry: async (id: string) => store.get(id),
  deleteEntry: async (id: string) => void store.delete(id),
}))
vi.mock("@/server/actions/transactions", () => ({ createTransactionAction: create }))

const USER = "019b0000-0000-7000-8000-000000000001"
const ID = "019b0000-0000-7000-8000-00000000000a"

const expense: TransactionInput = {
  type: "expense",
  amountCents: 2590n,
  date: "2026-12-10",
  description: "Padaria",
  notes: null,
  tags: ["café"],
  status: "paid",
  categoryId: ID,
  accountId: ID,
  creditCardId: null,
  installments: 1,
  repeat: null,
}

const waiting = (clientId: string, over: Partial<WaitingEntry> = {}): WaitingEntry => ({
  clientId,
  userId: USER,
  createdAt: store.size,
  values: expense,
  error: null,
  ...over,
})

type Sent = { userId: string; entries: { clientId: string; values: unknown }[] }
const fetchMock = vi.fn()
const answer = (status: number, results: unknown[] = []) =>
  new Response(JSON.stringify({ results }), { status })
const saveAll = async (_url: string, init: RequestInit) =>
  answer(
    200,
    (JSON.parse(init.body as string) as Sent).entries.map((e) => ({
      clientId: e.clientId,
      status: "saved",
    })),
  )

const setOnline = (onLine: boolean) => vi.stubGlobal("navigator", { onLine })

beforeEach(() => {
  store.clear()
  storage.broken = false
  create.mockReset()
  fetchMock.mockReset().mockImplementation(saveAll)
  vi.stubGlobal("fetch", fetchMock)
  setOnline(true)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe("sendWaiting", () => {
  it("sends everything in batches, oldest first, with money as text", async () => {
    for (let i = 0; i < 30; i++) store.set(`e${i}`, waiting(`e${i}`))
    expect(await sendWaiting(USER)).toEqual({ sent: 30, rejected: 0, stopped: null })
    const bodies = fetchMock.mock.calls.map(([, init]) => JSON.parse(init.body) as Sent)
    expect(bodies.map((b) => b.entries.length)).toEqual([25, 5])
    expect(bodies[0]!.entries[0]).toMatchObject({
      clientId: "e0",
      values: { amountCents: "2590" },
    })
    expect(store.size).toBe(0)
  })

  it("never sends another user's entries, nor the refused ones", async () => {
    store.set("other", waiting("other", { userId: "someone-else" }))
    store.set("bad", waiting("bad", { error: "Conta arquivada." }))
    expect(await sendWaiting(USER)).toEqual({ sent: 0, rejected: 0, stopped: null })
    expect(fetchMock).not.toHaveBeenCalled()
    expect(store.size).toBe(2)
  })

  it("keeps a refused entry with the reason and carries on with the others", async () => {
    store.set("a", waiting("a"))
    store.set("b", waiting("b"))
    fetchMock.mockResolvedValueOnce(
      answer(200, [
        { clientId: "a", status: "rejected", error: "Essa conta está arquivada." },
        { clientId: "b", status: "saved" },
      ]),
    )
    expect(await sendWaiting(USER)).toEqual({ sent: 1, rejected: 1, stopped: null })
    expect([...store.values()].map((e) => e.error)).toEqual(["Essa conta está arquivada."])
  })

  it.each([
    [401, "signed-out"],
    [409, "other-user"],
    [429, "later"],
    [500, "later"],
  ])("keeps everything when the server answers %i", async (status, stopped) => {
    store.set("a", waiting("a"))
    fetchMock.mockResolvedValueOnce(answer(status))
    expect(await sendWaiting(USER)).toEqual({ sent: 0, rejected: 0, stopped })
    expect(store.size).toBe(1)
  })

  it("keeps everything without connection, and does not insist on 'retry'", async () => {
    store.set("a", waiting("a"))
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"))
    expect((await sendWaiting(USER)).stopped).toBe("offline")
    fetchMock.mockResolvedValueOnce(answer(200, [{ clientId: "a", status: "retry" }]))
    expect((await sendWaiting(USER)).stopped).toBe("later")
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(store.size).toBe(1)
  })

  it("leaves the work to whoever holds the lock", async () => {
    vi.stubGlobal("navigator", {
      onLine: true,
      locks: {
        request: (_n: string, _o: object, run: (lock: null) => unknown) =>
          Promise.resolve(run(null)),
      },
    })
    store.set("a", waiting("a"))
    expect((await sendWaiting(USER)).stopped).toBe("busy")
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe("createOrWait", () => {
  it("answers with the saved ids when there is connection", async () => {
    create.mockResolvedValue({ ok: true, data: { ids: ["t1"] } })
    expect(await createOrWait(USER, expense)).toEqual({ status: "saved", ids: ["t1"] })
    expect(create.mock.calls[0]![0].clientId).toMatch(/^[0-9a-f-]{36}$/)
    expect(store.size).toBe(0)
  })

  it("shows the server's error without keeping the entry", async () => {
    create.mockResolvedValue({ ok: false, error: "Essa conta está arquivada." })
    expect(await createOrWait(USER, expense)).toEqual({
      status: "error",
      error: "Essa conta está arquivada.",
    })
    expect(store.size).toBe(0)
  })

  it("keeps it on the device without trying when offline", async () => {
    setOnline(false)
    expect((await createOrWait(USER, expense)).status).toBe("waiting")
    expect(create).not.toHaveBeenCalled()
    expect([...store.values()]).toMatchObject([{ userId: USER, values: expense, error: null }])
  })

  it("reuses the same id when the connection drops midway, so it is never saved twice", async () => {
    create.mockRejectedValue(new TypeError("Failed to fetch"))
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"))
    const outcome = await createOrWait(USER, expense)
    expect(outcome).toEqual({ status: "waiting", clientId: create.mock.calls[0]![0].clientId })
    expect([...store.keys()]).toEqual([create.mock.calls[0]![0].clientId])
  })

  it("gives up waiting for the answer after 10 s", async () => {
    vi.useFakeTimers()
    create.mockReturnValue(new Promise(() => {}))
    const outcome = createOrWait(USER, expense)
    await vi.advanceTimersByTimeAsync(10_000)
    expect((await outcome).status).toBe("waiting")
  })

  it("says so when the browser refuses to store it", async () => {
    setOnline(false)
    storage.broken = true
    expect(await createOrWait(USER, expense)).toMatchObject({ status: "error" })
  })
})

describe("outbox", () => {
  it("sends when it starts, corrects, discards and stops listening", async () => {
    vi.stubGlobal("window", new EventTarget())
    vi.stubGlobal("document", new EventTarget())
    store.set("a", waiting("a"))
    const stop = startOutbox(USER, () => {})
    await vi.waitFor(() => expect(store.size).toBe(0))

    setOnline(false)
    const id = await addWaiting(USER, expense)
    expect(await sendNow()).toBeNull()
    const kept = { ...store.get(id)!, error: "Motivo" }
    await correctWaiting(kept, { ...expense, amountCents: 1n })
    expect(store.get(id)).toMatchObject({ error: null, values: { amountCents: 1n } })
    expect(await discardWaiting(id)).toBe(true)
    expect(await discardWaiting(id)).toBe(false)

    await addWaiting(USER, expense)
    setOnline(true)
    window.dispatchEvent(new Event("online"))
    await vi.waitFor(() => expect(store.size).toBe(0))
    stop()
  })

  it("makes valid ids even where randomUUID does not exist (plain HTTP)", () => {
    const real = globalThis.crypto
    vi.stubGlobal("crypto", { getRandomValues: real.getRandomValues.bind(real) })
    expect(newClientId()).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    )
  })
})

describe("callAction", () => {
  it("turns a lost connection into a friendly error and lets redirects through", async () => {
    expect(await callAction(Promise.resolve({ ok: true, data: 1 }))).toEqual({ ok: true, data: 1 })
    const lost = () => callAction(Promise.reject(new TypeError("Failed to fetch")))
    expect(await lost()).toEqual({ ok: false, error: UNREACHABLE_ERROR })
    setOnline(false)
    expect(await lost()).toEqual({ ok: false, error: OFFLINE_ERROR })
    const redirect = Object.assign(new Error("NEXT_REDIRECT"), {
      digest: "NEXT_REDIRECT;push;/entrar;307;",
    })
    await expect(callAction(Promise.reject(redirect))).rejects.toBe(redirect)
  })
})

it("finds every script of a page, once", () => {
  const html = `<script src="/_next/static/chunks/a1.js" async></script>
    <script nonce="x">self.__next_f.push([1,"2:I[1,[\\"/_next/static/chunks/a1.js\\",\\"static/chunks/b-2.js\\"]"])</script>
    <script src="/_next/static/chunks/c.js?dpl=dpl_9"></script><link href="/_next/static/chunks/d.css">`
  expect(offlineScripts(html)).toEqual([
    "/_next/static/chunks/a1.js",
    "/_next/static/chunks/b-2.js",
    "/_next/static/chunks/c.js?dpl=dpl_9",
  ])
})

describe("drafts", () => {
  const data: OfflineFormData = {
    today: "2026-12-22",
    timezone: "America/Sao_Paulo",
    accounts: [
      { id: "a1", name: "Velha", icon: "wallet", color: 1, archived: true },
      { id: "a2", name: "Conta", icon: "wallet", color: 1, archived: false },
      { id: "a3", name: "Carteira", icon: "wallet", color: 1, archived: false },
    ],
    cards: [{ id: "c1", name: "Cartão", closingDay: 5, dueDay: 12, archived: false }],
    categories: [],
    lastAccountId: "a3",
    lastCardId: null,
  }

  it("starts from the last account used, never an archived one", () => {
    expect(newDraft(data)).toMatchObject({
      accountId: "a3",
      toAccountId: "a2",
      creditCardId: null,
      date: "2026-12-22",
    })
    expect(newDraft(data, { cardId: "c1" }).creditCardId).toBe("c1")
    expect(newDraft({ ...data, lastAccountId: "a1" }).accountId).toBe("a2")
  })

  it.each<TransactionInput>([
    expense,
    { ...expense, accountId: null, creditCardId: ID, installments: 3 } as TransactionInput,
    {
      ...expense,
      type: "income",
      repeat: { frequency: "monthly", interval: 1, endDate: "2027-06-10", autoMarkAsPaid: true },
    } as TransactionInput,
    {
      type: "transfer",
      amountCents: 100n,
      date: "2026-12-10",
      description: "",
      notes: "x",
      tags: [],
      status: "paid",
      fromAccountId: ID,
      toAccountId: USER,
    },
  ])("opens a kept entry with all its values ($type)", (values) => {
    const draft = draftFromInput(values)
    expect(draft).toMatchObject({ type: values.type, amountCents: values.amountCents })
    // What the device stores passes through JSON and is accepted again by the server.
    const again = transactionInputSchema.safeParse(JSON.parse(toJson(values)))
    expect(again.success && again.data.amountCents).toBe(values.amountCents)
    if (values.type === "income") {
      expect(draft).toMatchObject({ repeat: "monthly-1", repeatEndDate: "2027-06-10" })
    }
    if (values.type === "transfer") expect(draft.toAccountId).toBe(USER)
  })
})
