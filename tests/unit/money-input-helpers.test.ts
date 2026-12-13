import { describe, expect, it } from "vitest"
import {
  applyMaskedEdit,
  centsFromDigits,
  fiftyThirtyTwenty,
  formatCentsInput,
  MAX_CENTS,
  splitByWeights,
} from "@/lib/money"

const nbsp = (s: string) => s.replace(/ /g, "\u00a0")

describe("centsFromDigits (currency mask)", () => {
  it("treats every digit as shifting left", () => {
    expect(centsFromDigits("")).toBe(0n)
    expect(centsFromDigits("1")).toBe(1n)
    expect(centsFromDigits("1234")).toBe(1234n)
  })

  it("ignores formatting and leading zeros", () => {
    expect(centsFromDigits("R$ 1.234,56")).toBe(123456n)
    expect(centsFromDigits("000045")).toBe(45n)
    expect(centsFromDigits("abc")).toBe(0n)
  })

  it("caps at the maximum amount", () => {
    expect(centsFromDigits("9".repeat(30))).toBe(MAX_CENTS)
  })
})

describe("formatCentsInput", () => {
  it("shows the absolute value (sign is a separate toggle)", () => {
    expect(formatCentsInput(-1234n)).toBe(nbsp("R$ 12,34"))
    expect(formatCentsInput(0n)).toBe(nbsp("R$ 0,00"))
  })
})

describe("splitByWeights", () => {
  it("gives leftover cents to the first part", () => {
    expect(splitByWeights(100n, [1, 1, 1])).toEqual([34n, 33n, 33n])
    expect(splitByWeights(1n, [1, 1])).toEqual([1n, 0n])
  })

  it("always sums back to the total", () => {
    for (const total of [0n, 1n, 99n, 1001n, 123457n]) {
      const parts = splitByWeights(total, [5, 3, 2])
      expect(parts.reduce((a, b) => a + b, 0n)).toBe(total)
    }
  })

  it("rejects invalid weights", () => {
    expect(splitByWeights(10n, [])).toEqual([])
    expect(() => splitByWeights(10n, [0, 0])).toThrow(RangeError)
    expect(() => splitByWeights(10n, [1.5])).toThrow(RangeError)
    expect(() => splitByWeights(10n, [-1, 2])).toThrow(RangeError)
  })
})

describe("fiftyThirtyTwenty", () => {
  it("splits income 50/30/20", () => {
    expect(fiftyThirtyTwenty(500000n)).toEqual({
      essentials: 250000n,
      lifestyle: 150000n,
      savings: 100000n,
    })
  })

  it("keeps the odd cent in essentials", () => {
    const r = fiftyThirtyTwenty(1001n)
    expect(r.essentials + r.lifestyle + r.savings).toBe(1001n)
    expect(r.essentials).toBe(501n)
  })
})

describe("applyMaskedEdit (caret-independent mask)", () => {
  const show = (cents: bigint) => formatCentsInput(cents)

  it("appends a digit typed at the end, start or middle", () => {
    expect(applyMaskedEdit(show(0n), `${show(0n)}1`, 0n)).toBe(1n)
    expect(applyMaskedEdit(show(0n), `1${show(0n)}`, 0n)).toBe(1n)
    const mid = show(1234n) // "R$ 12,34"
    expect(applyMaskedEdit(mid, `${mid.slice(0, 4)}0${mid.slice(4)}`, 1234n)).toBe(12340n)
  })

  it("removes digits from the right, wherever they were deleted", () => {
    const text = show(1234n)
    expect(applyMaskedEdit(text, text.slice(0, -1), 1234n)).toBe(123n)
    expect(applyMaskedEdit(text, text.replace("2", ""), 1234n)).toBe(123n)
  })

  it("starts over when everything is replaced or pasted", () => {
    expect(applyMaskedEdit(show(1234n), "5", 1234n)).toBe(5n)
    expect(applyMaskedEdit(show(1234n), "R$ 99,90", 1234n)).toBe(9990n)
  })

  it("ignores edits that touch only symbols", () => {
    const text = show(1234n)
    expect(applyMaskedEdit(text, text.replace("R$", "R"), 1234n)).toBe(1234n)
  })

  it("works with the absolute value of negative amounts", () => {
    const text = `− ${show(500n)}`
    expect(applyMaskedEdit(text, `${text}1`, -500n)).toBe(5001n)
  })
})
