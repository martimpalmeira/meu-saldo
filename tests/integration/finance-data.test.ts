import { and, eq, isNull } from "drizzle-orm"
import { describe, expect, it, vi } from "vitest"
import {
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_INCOME_CATEGORIES,
} from "@/lib/catalog/default-categories"
import {
  createAccount,
  deleteAccount,
  getTotalBalance,
  listAccounts,
  setAccountArchived,
  updateAccount,
} from "@/server/data/accounts"
import {
  createCategory,
  deleteCategory,
  listCategories,
  mergeCategories,
  reorderCategories,
  setCategoryArchived,
  updateCategory,
} from "@/server/data/categories"
import { createCreditCard, listCreditCards } from "@/server/data/credit-cards"
import { advanceOnboarding, getPreferences } from "@/server/data/preferences"
import { db } from "@/server/db"
import { category, userPreferences } from "@/server/db/schema"
import { ensureUserDefaults } from "@/server/services/user-defaults"
import { createVerifiedUser } from "./helpers"

const account = {
  name: "Banco",
  type: "checking" as const,
  initialBalanceCents: 10000n,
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

async function newUser() {
  const { session } = await createVerifiedUser()
  return session.user.id
}

function countDefaults() {
  let total = 0
  for (const c of [...DEFAULT_EXPENSE_CATEGORIES, ...DEFAULT_INCOME_CATEGORIES]) {
    total += 1 + (c.children?.length ?? 0)
  }
  return total
}

describe("defaults on sign-up", () => {
  it("creates preferences and the default categories once", async () => {
    const userId = await newUser()
    await vi.waitFor(async () => {
      expect((await listCategories(userId)).length).toBe(countDefaults())
    })
    const prefs = await getPreferences(userId)
    expect(prefs).toMatchObject({
      currency: "BRL",
      timezone: "America/Sao_Paulo",
      onboardingStep: 0,
      onboardingCompletedAt: null,
    })

    expect(await ensureUserDefaults(userId)).toBe(false)
    expect((await listCategories(userId)).length).toBe(countDefaults())

    const all = await listCategories(userId)
    const food = all.find((c) => c.name === "Alimentação" && !c.parentId)!
    const restaurants = all.find((c) => c.name === "Restaurantes")!
    expect(restaurants.parentId).toBe(food.id)
    expect(restaurants.color).toBe(food.color)
    expect(restaurants.budgetGroup).toBe("lifestyle")
    expect(all.filter((c) => c.kind === "income").every((c) => c.budgetGroup === null)).toBe(true)
  })

  it("recreates missing preferences on demand", async () => {
    const userId = await newUser()
    await vi.waitFor(async () => expect((await listCategories(userId)).length).toBeGreaterThan(0))
    await db.delete(userPreferences).where(eq(userPreferences.userId, userId))
    await db.delete(category).where(eq(category.userId, userId))
    const prefs = await getPreferences(userId)
    expect(prefs.userId).toBe(userId)
    expect((await listCategories(userId)).length).toBe(countDefaults())
  })

  it("only moves the onboarding step forward", async () => {
    const userId = await newUser()
    await getPreferences(userId)
    await advanceOnboarding(userId, 3)
    await advanceOnboarding(userId, 1)
    const [row] = await db.select().from(userPreferences).where(eq(userPreferences.userId, userId))
    expect(row?.onboardingStep).toBe(3)
  })
})

describe("accounts", () => {
  it("creates, orders, archives and totals accounts", async () => {
    const userId = await newUser()
    const a = await createAccount(userId, account)
    const b = await createAccount(userId, {
      ...account,
      name: "Carteira",
      initialBalanceCents: -2500n,
    })
    const c = await createAccount(userId, {
      ...account,
      name: "Investimentos",
      initialBalanceCents: 99999n,
      includeInTotal: false,
    })
    expect([a.sortOrder, b.sortOrder, c.sortOrder]).toEqual([0, 1, 2])
    expect(await getTotalBalance(userId)).toBe(7500n)

    await setAccountArchived(userId, b.id, true)
    expect(await getTotalBalance(userId)).toBe(10000n)
    expect((await listAccounts(userId)).map((x) => x.id)).toEqual([a.id, c.id])
    expect((await listAccounts(userId, { includeArchived: true })).length).toBe(3)

    const updated = await updateAccount(userId, a.id, { ...account, name: "Banco novo" })
    expect(updated.name).toBe("Banco novo")
  })

  it("keeps big values exact (bigint cents)", async () => {
    const userId = await newUser()
    await createAccount(userId, { ...account, initialBalanceCents: 9_007_199_254_740_993n })
    expect(await getTotalBalance(userId)).toBe(9_007_199_254_740_993n)
  })

  it("deleting an account clears it as a card's default payment account", async () => {
    const userId = await newUser()
    const a = await createAccount(userId, account)
    await createCreditCard(userId, {
      name: "Cartão",
      limitCents: 100000n,
      closingDay: 5,
      dueDay: 12,
      defaultPaymentAccountId: a.id,
      color: 2,
      icon: "creditCard",
    })
    await deleteAccount(userId, a.id)
    const [card] = await listCreditCards(userId)
    expect(card?.defaultPaymentAccountId).toBeNull()
  })

  it("refuses an archived account as a card's default", async () => {
    const userId = await newUser()
    const a = await createAccount(userId, account)
    await setAccountArchived(userId, a.id, true)
    await expect(
      createCreditCard(userId, {
        name: "Cartão",
        limitCents: 0n,
        closingDay: 1,
        dueDay: 8,
        defaultPaymentAccountId: a.id,
        color: 2,
        icon: "creditCard",
      }),
    ).rejects.toThrow()
  })
})

describe("categories", () => {
  it("creates subcategories and blocks invalid parents", async () => {
    const userId = await newUser()
    const parent = await createCategory(userId, expense("Casa nova"))
    const child = await createCategory(userId, expense("Tinta", parent.id))
    expect(child.parentId).toBe(parent.id)

    await expect(createCategory(userId, expense("Pincel", child.id))).rejects.toThrow(
      /Subcategorias não podem ter subcategorias/,
    )
    await expect(
      createCategory(userId, { ...expense("Extra", parent.id), kind: "income", budgetGroup: null }),
    ).rejects.toThrow(/mesmo tipo/)
    await expect(createCategory(userId, expense("casa NOVA"))).rejects.toThrow(
      /já tem uma categoria/,
    )
    // Same name under a different parent is fine.
    const other = await createCategory(userId, expense("Outra casa"))
    await expect(createCategory(userId, expense("Tinta", other.id))).resolves.toBeTruthy()
  })

  it("defaults incomes to no group and expenses to lifestyle", async () => {
    const userId = await newUser()
    const income = await createCategory(userId, {
      ...expense("Bico"),
      kind: "income",
      budgetGroup: null,
    })
    expect(income.budgetGroup).toBeNull()
    const exp = await createCategory(userId, { ...expense("Sem grupo"), budgetGroup: null })
    expect(exp.budgetGroup).toBe("lifestyle")
  })

  it("never changes kind, and parents with children cannot become children", async () => {
    const userId = await newUser()
    const p1 = await createCategory(userId, expense("P1"))
    const p2 = await createCategory(userId, expense("P2"))
    await createCategory(userId, expense("Filha", p1.id))
    await expect(
      updateCategory(userId, p1.id, { ...expense("P1"), kind: "income", budgetGroup: null }),
    ).rejects.toThrow(/trocar/)
    await expect(updateCategory(userId, p1.id, expense("P1", p2.id))).rejects.toThrow(
      /tem subcategorias/,
    )
    await expect(updateCategory(userId, p2.id, expense("P2", p2.id))).rejects.toThrow(
      /dentro dela mesma/,
    )
    const moved = await updateCategory(userId, p2.id, expense("P2", null))
    expect(moved.parentId).toBeNull()
  })

  it("reorders siblings only", async () => {
    const userId = await newUser()
    const a = await createCategory(userId, expense("A"))
    const b = await createCategory(userId, expense("B"))
    const c = await createCategory(userId, expense("C"))
    const child = await createCategory(userId, expense("Filha", a.id))

    await reorderCategories(userId, [c.id, a.id, b.id])
    const rows = (await listCategories(userId, { kind: "expense" })).filter((r) =>
      [a.id, b.id, c.id].includes(r.id),
    )
    expect(rows.map((r) => r.name)).toEqual(["C", "A", "B"])

    await expect(reorderCategories(userId, [a.id, child.id])).rejects.toThrow(/mesmo grupo/)
    await expect(reorderCategories(userId, [a.id, a.id])).rejects.toThrow(/inválida/)
  })

  it("archives a parent with its children and restores in order", async () => {
    const userId = await newUser()
    const p = await createCategory(userId, expense("Viagem"))
    const c = await createCategory(userId, expense("Hotel", p.id))
    await setCategoryArchived(userId, p.id, true)
    const active = await listCategories(userId)
    expect(active.some((r) => r.id === p.id || r.id === c.id)).toBe(false)

    await expect(setCategoryArchived(userId, c.id, false)).rejects.toThrow(/Restaure antes/)
    await setCategoryArchived(userId, p.id, false)
    const restored = await listCategories(userId)
    expect(restored.filter((r) => r.id === p.id || r.id === c.id)).toHaveLength(2)
  })

  it("does not restore an archived category over an active one with the same name", async () => {
    const userId = await newUser()
    const old = await createCategory(userId, expense("Feira"))
    await setCategoryArchived(userId, old.id, true)
    await createCategory(userId, expense("Feira"))
    await expect(setCategoryArchived(userId, old.id, false)).rejects.toThrow(/já tem/)
  })

  it("merges categories, moving or combining subcategories", async () => {
    const userId = await newUser()
    const source = await createCategory(userId, expense("Comida"))
    const target = await createCategory(userId, expense("Mercadinho"))
    await createCategory(userId, expense("Frutas", source.id))
    const sourceTwin = await createCategory(userId, expense("Carnes", source.id))
    const targetTwin = await createCategory(userId, expense("carnes", target.id))

    await mergeCategories(userId, source.id, target.id)
    const all = await listCategories(userId, { includeArchived: true })
    expect(all.some((r) => r.id === source.id || r.id === sourceTwin.id)).toBe(false)
    const children = all.filter((r) => r.parentId === target.id).map((r) => r.name)
    expect(children.sort()).toEqual(["Frutas", "carnes"])
    expect(all.some((r) => r.id === targetTwin.id)).toBe(true)
  })

  it("collapses a parent into a subcategory and refuses invalid merges", async () => {
    const userId = await newUser()
    const source = await createCategory(userId, expense("Bar"))
    await createCategory(userId, expense("Chopp", source.id))
    const parent = await createCategory(userId, expense("Lazer extra"))
    const sub = await createCategory(userId, expense("Saídas", parent.id))
    await mergeCategories(userId, source.id, sub.id)
    const all = await listCategories(userId, { includeArchived: true })
    expect(all.some((r) => r.name === "Chopp" || r.name === "Bar")).toBe(false)

    const income = await createCategory(userId, {
      ...expense("Venda"),
      kind: "income",
      budgetGroup: null,
    })
    await expect(mergeCategories(userId, parent.id, income.id)).rejects.toThrow(/mesmo tipo/)
    await expect(mergeCategories(userId, parent.id, sub.id)).rejects.toThrow(/subcategoria dela/)
  })

  it("deletes a category with its subcategories", async () => {
    const userId = await newUser()
    const p = await createCategory(userId, expense("Temporária"))
    await createCategory(userId, expense("Filha", p.id))
    await deleteCategory(userId, p.id)
    const rows = await db
      .select()
      .from(category)
      .where(
        and(eq(category.userId, userId), eq(category.name, "Filha"), isNull(category.archivedAt)),
      )
    expect(rows).toHaveLength(0)
  })
})
