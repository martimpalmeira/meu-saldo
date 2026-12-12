import { describe, expect, it } from "vitest"
import { formatCents } from "@/lib/money"

// Intl uses a non-breaking space between "R$" and the number.
const nbsp = (s: string) => s.replace(/ /g, " ")

describe("formatCents", () => {
  it("formats integer cents as BRL", () => {
    expect(formatCents(0)).toBe(nbsp("R$ 0,00"))
    expect(formatCents(1)).toBe(nbsp("R$ 0,01"))
    expect(formatCents(1234)).toBe(nbsp("R$ 12,34"))
    expect(formatCents(123456)).toBe(nbsp("R$ 1.234,56"))
    expect(formatCents(100000000)).toBe(nbsp("R$ 1.000.000,00"))
  })

  it("accepts bigint", () => {
    expect(formatCents(987654321n)).toBe(nbsp("R$ 9.876.543,21"))
  })

  it("uses a real minus sign for negative values", () => {
    expect(formatCents(-1234)).toBe(nbsp("−R$ 12,34"))
  })

  it("rejects non-integer amounts (money is never a float)", () => {
    expect(() => formatCents(12.5)).toThrow(RangeError)
  })
})
