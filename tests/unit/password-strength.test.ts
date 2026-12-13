import { describe, expect, it } from "vitest"
import { estimatePasswordStrength } from "@/lib/password-strength"

describe("estimatePasswordStrength", () => {
  it("returns zero for empty and very short passwords", () => {
    expect(estimatePasswordStrength("").score).toBe(0)
    expect(estimatePasswordStrength("Ab1!").score).toBe(0)
  })

  it("penalizes common passwords and sequences", () => {
    expect(estimatePasswordStrength("12345678").score).toBe(0)
    expect(estimatePasswordStrength("senha123senha").score).toBeLessThanOrEqual(1)
  })

  it("penalizes the user's own name or e-mail", () => {
    const withName = estimatePasswordStrength("MarianaSilva2026!", [
      "Mariana Silva",
      "mariana@x.com",
    ])
    const without = estimatePasswordStrength("MarianaSilva2026!")
    expect(withName.score).toBeLessThan(without.score)
    expect(withName.tips.join(" ")).toMatch(/nome ou seu e-mail/)
  })

  it("rates long, varied passphrases as strong", () => {
    const r = estimatePasswordStrength("Cafe-com-Pao-na-Praia-77")
    expect(r.score).toBe(4)
    expect(r.label).toBe("Forte")
  })

  it("always gives a label matching the score", () => {
    for (const p of ["a", "abcdefgh", "Abcdefgh1", "Abcdefgh1!xyz", "Uma frase longa e boa!9"]) {
      const r = estimatePasswordStrength(p)
      expect(["Muito fraca", "Fraca", "Razoável", "Boa", "Forte"][r.score]).toBe(r.label)
    }
  })
})
