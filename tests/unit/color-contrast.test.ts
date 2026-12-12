import { describe, expect, it } from "vitest"
import { contrastRatio, deltaE, hexToRgb, relativeLuminance } from "@/lib/color-contrast"

describe("color contrast", () => {
  it("parses short and long hex", () => {
    expect(hexToRgb("#fff")).toEqual({ r: 255, g: 255, b: 255 })
    expect(hexToRgb("12805C")).toEqual({ r: 18, g: 128, b: 92 })
    expect(() => hexToRgb("#zzzzzz")).toThrow()
  })

  it("matches WCAG reference values", () => {
    expect(relativeLuminance("#000000")).toBe(0)
    expect(relativeLuminance("#ffffff")).toBeCloseTo(1, 5)
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5)
    expect(contrastRatio("#777777", "#ffffff")).toBeCloseTo(4.48, 2)
  })

  it("is symmetric", () => {
    expect(contrastRatio("#12805c", "#f7f8f6")).toBeCloseTo(contrastRatio("#f7f8f6", "#12805c"), 10)
  })

  it("measures perceptual distance", () => {
    expect(deltaE("#ff0000", "#ff0000")).toBe(0)
    expect(deltaE("#ff0000", "#0000ff")).toBeGreaterThan(100)
  })
})
