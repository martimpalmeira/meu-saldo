import { describe, expect, it } from "vitest"
import {
  changePasswordSchema,
  resetPasswordSchema,
  signInSchema,
  signUpSchema,
  totpCodeSchema,
} from "@/lib/validators/auth"

const firstMessage = (r: { success: boolean; error?: { issues: { message: string }[] } }) =>
  r.error?.issues[0]?.message

describe("signUpSchema", () => {
  it("normalizes the e-mail and trims the name", () => {
    const r = signUpSchema.parse({
      name: "  Ana  ",
      email: " Ana@Exemplo.COM ",
      password: "frase longa 123",
    })
    expect(r.email).toBe("ana@exemplo.com")
    expect(r.name).toBe("Ana")
  })

  it("explains short passwords in Portuguese", () => {
    const r = signUpSchema.safeParse({ name: "Ana", email: "ana@exemplo.com", password: "curta" })
    expect(r.success).toBe(false)
    expect(firstMessage(r)).toMatch(/8 caracteres/)
  })

  it("rejects invalid e-mails and empty names", () => {
    expect(
      signUpSchema.safeParse({ name: "", email: "ana@", password: "frase longa 123" }).success,
    ).toBe(false)
  })

  it("caps password length (bcrypt/scrypt DoS protection)", () => {
    const r = signUpSchema.safeParse({ name: "Ana", email: "a@b.co", password: "x".repeat(129) })
    expect(r.success).toBe(false)
  })
})

describe("signInSchema", () => {
  it("requires both fields", () => {
    expect(signInSchema.safeParse({ email: "a@b.co", password: "" }).success).toBe(false)
  })
})

describe("password confirmation", () => {
  it("requires matching confirmation", () => {
    const r = resetPasswordSchema.safeParse({
      password: "frase longa 123",
      confirm: "frase longa 124",
    })
    expect(firstMessage(r)).toBe("As senhas não são iguais.")
  })

  it("requires a new password different from the current one", () => {
    const r = changePasswordSchema.safeParse({
      currentPassword: "frase longa 123",
      newPassword: "frase longa 123",
      confirm: "frase longa 123",
    })
    expect(firstMessage(r)).toBe("A nova senha precisa ser diferente da atual.")
  })
})

describe("totpCodeSchema", () => {
  it("accepts exactly six digits", () => {
    expect(totpCodeSchema.parse(" 123456 ")).toBe("123456")
    expect(totpCodeSchema.safeParse("12345").success).toBe(false)
    expect(totpCodeSchema.safeParse("12345a").success).toBe(false)
  })
})
