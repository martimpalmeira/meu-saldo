import { describe, expect, it } from "vitest"
import { parseBRL, signedCents, splitInstallments, sumCents } from "@/lib/money"

describe("parseBRL", () => {
  it("parses Brazilian amounts into cents", () => {
    expect(parseBRL("1.234,56")).toBe(123456n)
    expect(parseBRL("R$ 12")).toBe(1200n)
    expect(parseBRL("R$ 12,5")).toBe(1250n)
    expect(parseBRL("0,01")).toBe(1n)
    expect(parseBRL("1234")).toBe(123400n)
    expect(parseBRL("−10,00")).toBe(-1000n)
    expect(parseBRL("-1.000.000,00")).toBe(-100000000n)
  })

  it("rejects text that is not an amount", () => {
    for (const bad of ["", "abc", "1,234", "12.34", "1.23,00", "10,", "R$", "1e5"]) {
      expect(parseBRL(bad)).toBeNull()
    }
    expect(parseBRL("999.999.999.999.999,00")).toBeNull()
  })
})

describe("installments and sums", () => {
  it("puts leftover cents in the first installment (spec 6.3)", () => {
    expect(splitInstallments(10000n, 3)).toEqual([3334n, 3333n, 3333n])
    expect(splitInstallments(10002n, 4)).toEqual([2502n, 2500n, 2500n, 2500n])
    expect(splitInstallments(500n, 1)).toEqual([500n])
    expect(sumCents(splitInstallments(123457n, 7))).toBe(123457n)
  })

  it("refuses impossible splits", () => {
    expect(() => splitInstallments(2n, 3)).toThrow(RangeError)
    expect(() => splitInstallments(100n, 0)).toThrow(RangeError)
    expect(() => splitInstallments(100n, 121)).toThrow(RangeError)
  })

  it("sums exactly and applies direction", () => {
    expect(sumCents([9_007_199_254_740_993n, 1n])).toBe(9_007_199_254_740_994n)
    expect(sumCents([])).toBe(0n)
    expect(signedCents("in", 500n)).toBe(500n)
    expect(signedCents("out", 500n)).toBe(-500n)
  })
})
