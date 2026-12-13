import { render } from "react-email"
import { describe, expect, it } from "vitest"
import { ActionEmail } from "@/emails/action-email"
import { emailMessages } from "@/server/email/messages"

const when = new Date("2026-03-10T15:30:00Z")

describe("emailMessages", () => {
  it("greets by first name and carries the action link", () => {
    const m = emailMessages.verifyEmail({
      name: "Ana Paula Souza",
      url: "https://app/verify?token=x",
    })
    expect(m.paragraphs[0]).toBe("Olá, Ana!")
    expect(m.action?.url).toBe("https://app/verify?token=x")
    expect(m.subject).toMatch(/Confirme seu e-mail/)
  })

  it("falls back to a neutral greeting", () => {
    expect(emailMessages.resetPassword({ name: "  ", url: "u" }).paragraphs[0]).toBe("Olá!")
  })

  it("formats dates in Brasília time", () => {
    const m = emailMessages.newLogin({
      name: "Ana",
      when,
      device: "Chrome no Windows",
      location: "São Paulo, SP",
      securityUrl: "https://app/configuracoes/seguranca",
    })
    const text = m.paragraphs.join(" ")
    expect(text).toContain("Chrome no Windows")
    expect(text).toContain("perto de São Paulo, SP")
    expect(text).toContain("12:30")
  })

  it("never includes financial terms or amounts in security e-mails", () => {
    const all = [
      emailMessages.passwordChanged({ name: "Ana", when, supportUrl: "u" }),
      emailMessages.twoFactorDisabled({ name: "Ana", when, securityUrl: "u" }),
      emailMessages.existingAccount({ name: "Ana", url: "u" }),
    ]
    for (const m of all) expect(JSON.stringify(m)).not.toMatch(/R\$|saldo de|\d+,\d{2}/)
  })
})

describe("ActionEmail", () => {
  it("renders HTML and plain text with the link and escapes user content", async () => {
    const m = emailMessages.verifyEmail({ name: "<script>x</script>", url: "https://app/v?t=1" })
    const element = <ActionEmail appUrl="https://app" {...m} />
    const html = await render(element)
    const text = await render(element, { plainText: true })
    expect(html).toContain("https://app/v?t=1")
    expect(html).not.toContain("<script>x</script>")
    expect(text).toContain("Confirmar e-mail")
  })
})
