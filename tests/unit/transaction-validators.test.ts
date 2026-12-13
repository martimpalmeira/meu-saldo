import { describe, expect, it } from "vitest"
import { transactionInputSchema } from "@/lib/validators/transactions"

const A = "01970000-0000-7000-8000-00000000000a"
const B = "01970000-0000-7000-8000-00000000000b"
const C = "01970000-0000-7000-8000-00000000000c"

const expense = {
  type: "expense",
  amountCents: 1999n,
  date: "2026-12-12",
  description: "  Mercado ",
  status: "paid",
  categoryId: C,
  accountId: A,
}

describe("transactionInputSchema", () => {
  it("accepts a minimal expense and normalizes optional fields", () => {
    const v = transactionInputSchema.parse(expense)
    expect(v).toMatchObject({ description: "Mercado", notes: null, tags: [] })
    expect(transactionInputSchema.parse({ ...expense, description: undefined }).description).toBe(
      "",
    )
  })

  it("requires a positive amount, a real date, a category and an account", () => {
    expect(transactionInputSchema.safeParse({ ...expense, amountCents: 0n }).success).toBe(false)
    expect(transactionInputSchema.safeParse({ ...expense, amountCents: -5n }).success).toBe(false)
    expect(transactionInputSchema.safeParse({ ...expense, amountCents: 1.5 }).success).toBe(false)
    expect(transactionInputSchema.safeParse({ ...expense, date: "2026-02-30" }).success).toBe(false)
    expect(transactionInputSchema.safeParse({ ...expense, categoryId: "" }).success).toBe(false)
    expect(transactionInputSchema.safeParse({ ...expense, accountId: undefined }).success).toBe(
      false,
    )
    expect(transactionInputSchema.safeParse({ ...expense, status: "late" }).success).toBe(false)
  })

  it("cleans tags: drops #, trims, removes duplicates ignoring case, max 10", () => {
    const v = transactionInputSchema.parse({ ...expense, tags: ["#Viagem", "viagem", " praia "] })
    expect(v.tags).toEqual(["Viagem", "praia"])
    const many = Array.from({ length: 11 }, (_, i) => `t${i}`)
    expect(transactionInputSchema.safeParse({ ...expense, tags: many }).success).toBe(false)
    expect(transactionInputSchema.safeParse({ ...expense, tags: ["#"] }).success).toBe(false)
  })

  it("validates transfers between two different accounts", () => {
    const transfer = {
      type: "transfer",
      amountCents: 100n,
      date: "2026-12-12",
      status: "paid",
      fromAccountId: A,
      toAccountId: B,
    }
    expect(transactionInputSchema.safeParse(transfer).success).toBe(true)
    const same = transactionInputSchema.safeParse({ ...transfer, toAccountId: A })
    expect(same.success).toBe(false)
    expect(same.error?.issues[0]?.message).toBe("Escolha uma conta diferente da de origem.")
  })

  it("limits text lengths", () => {
    expect(
      transactionInputSchema.safeParse({ ...expense, description: "x".repeat(121) }).success,
    ).toBe(false)
    expect(transactionInputSchema.safeParse({ ...expense, notes: "x".repeat(501) }).success).toBe(
      false,
    )
  })
})
