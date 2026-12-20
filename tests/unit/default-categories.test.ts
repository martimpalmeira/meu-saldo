import { describe, expect, it } from "vitest"
import { COLOR_KEYS } from "@/lib/catalog/colors"
import {
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_INCOME_CATEGORIES,
} from "@/lib/catalog/default-categories"
import { ACCOUNT_ICON_KEYS, asIconKey, ICON_GROUPS, ICON_KEYS, ICONS } from "@/lib/catalog/icons"

describe("default categories (spec 6.7)", () => {
  it("has the expected main categories", () => {
    expect(DEFAULT_EXPENSE_CATEGORIES.map((c) => c.name)).toEqual([
      "Moradia",
      "Alimentação",
      "Transporte",
      "Saúde",
      "Educação",
      "Lazer",
      "Compras",
      "Assinaturas e serviços",
      "Cuidados pessoais",
      "Pets",
      "Impostos e taxas",
      "Presentes e doações",
      "Investimentos e reserva",
      "Outros",
    ])
    expect(DEFAULT_INCOME_CATEGORIES.map((c) => c.name)).toEqual([
      "Salário",
      "Freelance/autônomo",
      "Rendimentos",
      "Reembolsos",
      "Presentes recebidos",
      "Outras receitas",
    ])
  })

  it("uses valid icons and colors", () => {
    for (const c of [...DEFAULT_EXPENSE_CATEGORIES, ...DEFAULT_INCOME_CATEGORIES]) {
      expect(ICON_KEYS).toContain(c.icon)
      expect(COLOR_KEYS).toContain(c.color)
      for (const child of c.children ?? []) expect(ICON_KEYS).toContain(child.icon)
    }
  })

  it("gives every expense a budget group and no income a group", () => {
    for (const c of DEFAULT_EXPENSE_CATEGORIES) expect(c.budgetGroup).toBeDefined()
    for (const c of DEFAULT_INCOME_CATEGORIES) {
      expect(c.budgetGroup).toBeUndefined()
      expect(c.children ?? []).toHaveLength(0)
    }
  })

  it("has unique names among siblings", () => {
    const names = (list: { name: string }[]) => list.map((c) => c.name.toLowerCase())
    for (const list of [DEFAULT_EXPENSE_CATEGORIES, DEFAULT_INCOME_CATEGORIES]) {
      expect(new Set(names(list)).size).toBe(list.length)
      for (const c of list) {
        const children = c.children ?? []
        expect(new Set(names(children)).size).toBe(children.length)
      }
    }
  })

  it("marks restaurants and gym as lifestyle, inside essentials parents", () => {
    const food = DEFAULT_EXPENSE_CATEGORIES.find((c) => c.name === "Alimentação")!
    expect(food.budgetGroup).toBe("essentials")
    expect(food.children?.find((c) => c.name === "Restaurantes")?.budgetGroup).toBe("lifestyle")
    const health = DEFAULT_EXPENSE_CATEGORIES.find((c) => c.name === "Saúde")!
    expect(health.children?.find((c) => c.name === "Academia")?.budgetGroup).toBe("lifestyle")
  })
})

describe("icon catalog", () => {
  it("has a label for every icon and falls back to 'other'", () => {
    for (const key of ICON_KEYS) expect(ICONS[key].label.length).toBeGreaterThan(0)
    expect(asIconKey("cart")).toBe("cart")
    expect(asIconKey("removed-icon")).toBe("other")
  })

  it("keeps every key ever stored in the database (keys are never renamed or removed)", () => {
    // The 81 icons of the first catalog (Fase 2). Users' categories, accounts and goals point to them.
    const original =
      "house key building zap droplet wifi wrench lightbulb flame sofa utensils cart restaurant bike croissant coffee pizza beer cake car fuel taxi bus train parking plane cog health pill stethoscope shieldPlus dumbbell graduation book pencil school baby party ticket clapperboard gamepad music headphones bag shirt smartphone laptop gem store package repeat tv app sparkles scissors paw cat dog landmark receipt file percent gift handHeart heart piggy vault chart trendingUp banknote coins handCoins wallet creditCard briefcase refund umbrella leaf tag other"
    for (const key of original.split(" ")) expect(ICON_KEYS).toContain(key)
  })

  it("puts every icon in a known group, with search keywords and no repeated drawing", () => {
    expect(ICON_KEYS.length).toBeGreaterThanOrEqual(200)
    const drawings = new Set()
    for (const key of ICON_KEYS) {
      const entry = ICONS[key]
      expect(Object.keys(ICON_GROUPS)).toContain(entry.group)
      expect(entry.keywords.trim().length).toBeGreaterThan(0)
      drawings.add(entry.icon)
    }
    expect(drawings.size).toBe(ICON_KEYS.length)
    for (const key of ACCOUNT_ICON_KEYS) expect(ICON_KEYS).toContain(key)
  })
})
