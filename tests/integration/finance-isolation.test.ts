import { eq } from "drizzle-orm"
import { beforeEach, describe, expect, it, vi } from "vitest"
import {
  createAccountAction,
  deleteAccountAction,
  setAccountArchivedAction,
  updateAccountAction,
} from "@/server/actions/accounts"
import {
  createCategoryAction,
  deleteCategoryAction,
  mergeCategoriesAction,
  reorderCategoriesAction,
  setCategoryArchivedAction,
  updateCategoryAction,
} from "@/server/actions/categories"
import { saveCardStepAction, saveCategoriesStepAction } from "@/server/actions/onboarding"
import {
  createAccount,
  deleteAccount,
  getAccount,
  getTotalBalance,
  listAccounts,
  setAccountArchived,
  updateAccount,
} from "@/server/data/accounts"
import {
  archiveCategories,
  createCategory,
  deleteCategory,
  getCategory,
  listCategories,
  mergeCategories,
  reorderCategories,
  setCategoryArchived,
  updateCategory,
} from "@/server/data/categories"
import { createCreditCard, listCreditCards } from "@/server/data/credit-cards"
import { db } from "@/server/db"
import { category, creditCard, financialAccount } from "@/server/db/schema"
import { createVerifiedUser, requestHeaders } from "./helpers"
import { current } from "./request-mock"

vi.mock("next/headers", async () => (await import("./request-mock")).nextHeadersMock)
vi.mock("next/cache", () => ({ revalidatePath: () => {} }))
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`NEXT_REDIRECT:${to}`)
  },
}))

const account = {
  name: "Conta da Ana",
  type: "checking" as const,
  initialBalanceCents: 50000n,
  color: 1,
  icon: "landmark" as const,
  includeInTotal: true,
}
const expense = (name: string, parentId: string | null = null) => ({
  name,
  kind: "expense" as const,
  icon: "cart" as const,
  color: 2,
  parentId,
  budgetGroup: "essentials" as const,
})
const card = (defaultPaymentAccountId: string | null) => ({
  name: "Cartão",
  limitCents: 1000n,
  closingDay: 1,
  dueDay: 8,
  defaultPaymentAccountId,
  color: 2,
  icon: "creditCard" as const,
})

/** Ana owns data; Bruno is signed in and tries to reach it. */
async function setup() {
  const ana = await createVerifiedUser("Ana")
  const bruno = await createVerifiedUser("Bruno")
  const anaId = ana.session.user.id
  const brunoId = bruno.session.user.id
  const anaAccount = await createAccount(anaId, account)
  const anaParent = await createCategory(anaId, expense("Da Ana"))
  const anaChild = await createCategory(anaId, expense("Filha da Ana", anaParent.id))
  const brunoParent = await createCategory(brunoId, expense("Do Bruno"))
  current.headers = requestHeaders(bruno.cookie)
  return { anaId, brunoId, anaAccount, anaParent, anaChild, brunoParent }
}

async function anaStillIntact(s: Awaited<ReturnType<typeof setup>>) {
  const acc = await getAccount(s.anaId, s.anaAccount.id)
  expect(acc).toMatchObject({ name: account.name, archivedAt: null, initialBalanceCents: 50000n })
  const parent = await getCategory(s.anaId, s.anaParent.id)
  expect(parent).toMatchObject({ name: "Da Ana", archivedAt: null })
  const child = await getCategory(s.anaId, s.anaChild.id)
  expect(child).toMatchObject({ parentId: s.anaParent.id, archivedAt: null })
}

describe("finance data isolation (data layer)", () => {
  beforeEach(() => {
    current.headers = new Headers()
  })

  it("never lists or reads another user's accounts and categories", async () => {
    const s = await setup()
    expect(await getAccount(s.brunoId, s.anaAccount.id)).toBeNull()
    expect(await getCategory(s.brunoId, s.anaParent.id)).toBeNull()
    const brunoAccounts = await listAccounts(s.brunoId, { includeArchived: true })
    expect(brunoAccounts.some((a) => a.id === s.anaAccount.id)).toBe(false)
    const brunoCategories = await listCategories(s.brunoId, { includeArchived: true })
    expect(brunoCategories.some((c) => c.userId !== s.brunoId)).toBe(false)
    expect(await getTotalBalance(s.brunoId)).toBe(0n)
  })

  it("rejects writes on another user's records", async () => {
    const s = await setup()
    await expect(updateAccount(s.brunoId, s.anaAccount.id, account)).rejects.toThrow()
    await expect(setAccountArchived(s.brunoId, s.anaAccount.id, true)).rejects.toThrow()
    await expect(deleteAccount(s.brunoId, s.anaAccount.id)).rejects.toThrow()
    await expect(updateCategory(s.brunoId, s.anaParent.id, expense("x"))).rejects.toThrow()
    await expect(setCategoryArchived(s.brunoId, s.anaParent.id, true)).rejects.toThrow()
    await expect(deleteCategory(s.brunoId, s.anaParent.id)).rejects.toThrow()
    await expect(reorderCategories(s.brunoId, [s.anaParent.id])).rejects.toThrow()
    await archiveCategories(s.brunoId, [s.anaParent.id, s.anaChild.id])
    await anaStillIntact(s)
  })

  it("never links to another user's records", async () => {
    const s = await setup()
    await expect(createCategory(s.brunoId, expense("Intrusa", s.anaParent.id))).rejects.toThrow()
    await expect(
      updateCategory(s.brunoId, s.brunoParent.id, expense("Do Bruno", s.anaParent.id)),
    ).rejects.toThrow()
    await expect(mergeCategories(s.brunoId, s.brunoParent.id, s.anaParent.id)).rejects.toThrow()
    await expect(mergeCategories(s.brunoId, s.anaParent.id, s.brunoParent.id)).rejects.toThrow()
    await expect(createCreditCard(s.brunoId, card(s.anaAccount.id))).rejects.toThrow()
    expect(await listCreditCards(s.brunoId)).toHaveLength(0)
    await anaStillIntact(s)
  })

  it("the database itself refuses cross-user references", async () => {
    const s = await setup()
    await expect(
      db
        .insert(category)
        .values({ ...expense("Direto"), userId: s.brunoId, parentId: s.anaParent.id }),
    ).rejects.toThrow()
    await expect(
      db.insert(creditCard).values({ ...card(s.anaAccount.id), userId: s.brunoId }),
    ).rejects.toThrow()
    const [row] = await db
      .select()
      .from(financialAccount)
      .where(eq(financialAccount.id, s.anaAccount.id))
    expect(row?.userId).toBe(s.anaId)
  })
})

describe("finance data isolation (Server Actions)", () => {
  beforeEach(() => {
    current.headers = new Headers()
  })

  it("refuses every action on another user's ids", async () => {
    const s = await setup()
    const results = await Promise.all([
      updateAccountAction({ ...account, id: s.anaAccount.id }),
      setAccountArchivedAction({ id: s.anaAccount.id, archived: true }),
      deleteAccountAction({ id: s.anaAccount.id }),
      updateCategoryAction({ id: s.anaParent.id, values: expense("Hackeada") }),
      setCategoryArchivedAction({ id: s.anaParent.id, archived: true }),
      deleteCategoryAction({ id: s.anaChild.id }),
      reorderCategoriesAction({ ids: [s.anaParent.id] }),
      mergeCategoriesAction({ sourceId: s.brunoParent.id, targetId: s.anaParent.id }),
      createCategoryAction(expense("Intrusa", s.anaParent.id)),
      saveCardStepAction(card(s.anaAccount.id)),
    ])
    for (const r of results) expect(r.ok).toBe(false)
    await saveCategoriesStepAction({ archiveIds: [s.anaParent.id] })
    await anaStillIntact(s)
  })

  it("ignores a userId sent by the client", async () => {
    const s = await setup()
    const result = await createAccountAction({ ...account, name: "Minha", userId: s.anaId })
    expect(result.ok).toBe(true)
    const anaNames = (await listAccounts(s.anaId)).map((a) => a.name)
    expect(anaNames).not.toContain("Minha")
    expect((await listAccounts(s.brunoId)).map((a) => a.name)).toContain("Minha")
  })

  it("requires a session", async () => {
    await expect(createAccountAction(account)).rejects.toThrow(/NEXT_REDIRECT:\/entrar/)
  })
})
