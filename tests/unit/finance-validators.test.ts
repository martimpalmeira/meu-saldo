import { describe, expect, it } from "vitest"
import {
  accountSchema,
  categorySchema,
  creditCardSchema,
  incomeSchema,
  mergeCategoriesSchema,
  preferencesSchema,
} from "@/lib/validators/finance"

const account = {
  name: "Nubank",
  type: "checking",
  initialBalanceCents: 12345n,
  color: 1,
  icon: "landmark",
  includeInTotal: true,
}
const id = "01970000-0000-7000-8000-000000000001"

describe("accountSchema", () => {
  it("accepts a valid account, with negative balance", () => {
    expect(accountSchema.parse(account).initialBalanceCents).toBe(12345n)
    expect(
      accountSchema.parse({ ...account, initialBalanceCents: -500n }).initialBalanceCents,
    ).toBe(-500n)
  })

  it("converts digit strings and integers into bigint cents", () => {
    expect(
      accountSchema.parse({ ...account, initialBalanceCents: "999" }).initialBalanceCents,
    ).toBe(999n)
    expect(accountSchema.parse({ ...account, initialBalanceCents: 10 }).initialBalanceCents).toBe(
      10n,
    )
  })

  it("rejects floats, huge values, markup, unknown icons and colors", () => {
    expect(accountSchema.safeParse({ ...account, initialBalanceCents: 10.5 }).success).toBe(false)
    expect(accountSchema.safeParse({ ...account, initialBalanceCents: "1.5" }).success).toBe(false)
    expect(accountSchema.safeParse({ ...account, initialBalanceCents: 10n ** 20n }).success).toBe(
      false,
    )
    expect(accountSchema.safeParse({ ...account, name: "<b>x</b>" }).success).toBe(false)
    expect(accountSchema.safeParse({ ...account, name: "   " }).success).toBe(false)
    expect(accountSchema.safeParse({ ...account, icon: "rocket-x" }).success).toBe(false)
    expect(accountSchema.safeParse({ ...account, color: 13 }).success).toBe(false)
    expect(accountSchema.safeParse({ ...account, type: "crypto" }).success).toBe(false)
  })
})

describe("categorySchema", () => {
  const base = {
    name: "Mercado",
    kind: "expense",
    icon: "cart",
    color: 2,
    parentId: null,
    budgetGroup: "essentials",
  }

  it("accepts expenses with a group and incomes without", () => {
    expect(categorySchema.safeParse(base).success).toBe(true)
    expect(categorySchema.safeParse({ ...base, kind: "income", budgetGroup: null }).success).toBe(
      true,
    )
  })

  it("rejects a budget group on incomes and bad parent ids", () => {
    expect(categorySchema.safeParse({ ...base, kind: "income" }).success).toBe(false)
    expect(categorySchema.safeParse({ ...base, parentId: "1" }).success).toBe(false)
  })
})

describe("creditCardSchema", () => {
  const card = {
    name: "Cartão",
    limitCents: 500000n,
    closingDay: 3,
    dueDay: 10,
    defaultPaymentAccountId: null,
    color: 2,
    icon: "creditCard",
  }
  it("validates days and non-negative limits", () => {
    expect(creditCardSchema.safeParse(card).success).toBe(true)
    expect(creditCardSchema.safeParse({ ...card, closingDay: 0 }).success).toBe(false)
    expect(creditCardSchema.safeParse({ ...card, dueDay: 32 }).success).toBe(false)
    expect(creditCardSchema.safeParse({ ...card, limitCents: -1n }).success).toBe(false)
  })
})

describe("other schemas", () => {
  it("refuses merging a category into itself", () => {
    expect(mergeCategoriesSchema.safeParse({ sourceId: id, targetId: id }).success).toBe(false)
  })

  it("validates time zones and week start", () => {
    const ok = { timezone: "America/Manaus", weekStartsOn: 1, theme: "dark" }
    expect(preferencesSchema.safeParse(ok).success).toBe(true)
    expect(preferencesSchema.safeParse({ ...ok, timezone: "Mars/Olympus" }).success).toBe(false)
    expect(preferencesSchema.safeParse({ ...ok, weekStartsOn: 3 }).success).toBe(false)
  })

  it("accepts an empty income and rejects negative ones", () => {
    expect(incomeSchema.safeParse({ monthlyIncomeCents: null }).success).toBe(true)
    expect(incomeSchema.safeParse({ monthlyIncomeCents: -1n }).success).toBe(false)
  })
})
