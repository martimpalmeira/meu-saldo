import { createHmac } from "node:crypto"
import type { Page } from "@playwright/test"
import { expect, test } from "./support/fixtures"
import { PASSWORD, signUpVerified, uniqueEmail, waitForMail } from "./support/auth"

function base32(input: string) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"
  let bits = 0
  let value = 0
  const out: number[] = []
  for (const c of input.replace(/=+$/, "").toUpperCase()) {
    value = (value << 5) | alphabet.indexOf(c)
    bits += 5
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff)
      bits -= 8
    }
  }
  return Buffer.from(out)
}

function totp(secret: string) {
  const buf = Buffer.alloc(8)
  buf.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)))
  const h = createHmac("sha1", base32(secret)).update(buf).digest()
  const o = h[h.length - 1]! & 0x0f
  return ((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).toString().padStart(6, "0")
}

async function openUserMenu(page: Page) {
  await page.getByRole("button", { name: "Abrir menu da conta" }).click()
}

// One account per test; the serial flow below shares state between steps.
test.describe("authentication", () => {
  test("sign-up → confirm e-mail → sign in → enable 2FA → sign out → sign in with 2FA", async ({
    page,
  }) => {
    const email = uniqueEmail("fluxo")

    // Sign-up
    await page.goto("/cadastro")
    await page.getByLabel("Como podemos te chamar?").fill("Marina Teste")
    await page.getByLabel("E-mail").fill(email)
    await page.getByLabel("Crie uma senha").fill(PASSWORD)
    await expect(page.getByText("Força da senha").filter({ visible: true })).toBeVisible()
    await page.getByRole("button", { name: "Criar conta grátis" }).click()
    await expect(page).toHaveURL(/\/verificar-email$/)
    await expect(page.getByRole("heading", { name: "Confira seu e-mail" })).toBeVisible()

    // Signing in before confirming is refused.
    await page.goto("/entrar")
    await page.getByLabel("E-mail").fill(email)
    await page.getByLabel("Senha", { exact: true }).fill(PASSWORD)
    await page.getByRole("button", { name: "Entrar" }).click()
    await expect(page).toHaveURL(/\/verificar-email$/)

    // Confirm through the e-mail link: signs in automatically.
    const mail = await waitForMail(email, "verifyEmail")
    await page.goto(mail.action!.url)
    await expect(page.getByRole("heading", { name: "E-mail confirmado!" })).toBeVisible()
    await page.getByRole("link", { name: "Começar" }).click()
    // First access goes through the guided setup.
    await expect(page).toHaveURL(/\/onboarding$/)
    await page.getByRole("button", { name: "Pular configuração" }).click()
    await expect(page).toHaveURL(/\/inicio$/)

    // Enable 2FA
    await page.goto("/configuracoes/seguranca")
    await page.getByRole("button", { name: "Ativar verificação em duas etapas" }).click()
    const dialog = page.getByRole("dialog")
    await dialog.getByLabel("Sua senha").fill(PASSWORD)
    await dialog.getByRole("button", { name: "Continuar" }).click()
    await dialog.getByText("Não consigo ler o QR code").click()
    const secret = (await dialog.locator("code").innerText()).trim()
    expect(secret).toMatch(/^[A-Z2-7]+=*$/)
    await dialog.getByLabel("Código de 6 números").fill(totp(secret))
    await expect(
      dialog.getByRole("list", { name: "Códigos de backup" }).getByRole("listitem"),
    ).toHaveCount(10)
    await dialog.getByRole("button", { name: "Já guardei os códigos" }).click()
    await expect(page.getByText("Ativa", { exact: true }).filter({ visible: true })).toBeVisible()

    // Sign out
    await openUserMenu(page)
    await page.getByRole("menuitem", { name: "Sair" }).click()
    await expect(page).toHaveURL(/\/entrar$/)
    await page.goto("/inicio")
    await expect(page).toHaveURL(/\/entrar\?next=/)

    // Sign in again: password, then the authenticator code.
    await page.getByLabel("E-mail").fill(email)
    await page.getByLabel("Senha", { exact: true }).fill(PASSWORD)
    await page.getByRole("button", { name: "Entrar" }).click()
    await expect(page).toHaveURL(/\/verificacao-2fa/)
    await page.getByLabel("Código de 6 números").fill(totp(secret))
    await expect(page).toHaveURL(/\/inicio$/)

    // The security history shows what happened.
    await page.goto("/configuracoes/seguranca")
    await expect(
      page.getByText("Verificação em duas etapas ativada").filter({ visible: true }),
    ).toBeVisible()
  })

  test("password sign-in goes straight to the home page or to the page asked for", async ({
    page,
  }) => {
    const email = await signUpVerified(page, "destino")
    for (const [from, to] of [
      ["/entrar", /\/inicio$/],
      ["/relatorios", /\/relatorios$/],
    ] as const) {
      await page.context().clearCookies()
      const visited: string[] = []
      page.on("framenavigated", (frame) => visited.push(frame.url()))
      await page.goto(from)
      await page.getByLabel("E-mail").fill(email)
      await page.getByLabel("Senha", { exact: true }).fill(PASSWORD)
      await page.getByRole("button", { name: "Entrar", exact: true }).click()
      await expect(page).toHaveURL(to)
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
      await page.waitForLoadState("networkidle")
      await expect(page).toHaveURL(to)
      expect(visited.filter((url) => url.includes("/verificar-email"))).toEqual([])
    }
  })

  test("wrong password shows a friendly error and excessive attempts are blocked", async ({
    page,
  }) => {
    await page.goto("/entrar")
    const email = uniqueEmail("bloqueio")
    await page.getByLabel("E-mail").fill(email)
    const alert = page.getByRole("alert").filter({ hasText: /incorretos|Muitas tentativas/ })

    for (let i = 0; i < 5; i++) {
      await page.getByLabel("Senha", { exact: true }).fill(`senha errada ${i}`)
      await page.getByRole("button", { name: "Entrar" }).click()
      await expect(alert).toContainText("E-mail ou senha incorretos")
    }
    await page.getByLabel("Senha", { exact: true }).fill("mais uma tentativa")
    await page.getByRole("button", { name: "Entrar" }).click()
    await expect(alert).toContainText("Muitas tentativas")
  })

  test("password reset flow", async ({ page }) => {
    const email = uniqueEmail("reset")
    const res = await page.request.post("/api/auth/sign-up/email", {
      data: {
        name: "Reset",
        email,
        password: PASSWORD,
        callbackURL: "/verificar-email/confirmado",
      },
    })
    expect(res.ok()).toBe(true)

    await page.goto("/esqueci-senha")
    await page.getByLabel("E-mail da sua conta").fill(email)
    await page.getByRole("button", { name: "Enviar link" }).click()
    await expect(page.getByText("Confira seu e-mail").filter({ visible: true })).toBeVisible()

    const mail = await waitForMail(email, "resetPassword")
    await page.goto(mail.action!.url)
    await expect(page).toHaveURL(/\/redefinir-senha\?token=/)
    const newPassword = "outra frase longa 2026!"
    await page.getByLabel("Nova senha", { exact: true }).fill(newPassword)
    await page.getByLabel("Repita a nova senha").fill(newPassword)
    await page.getByRole("button", { name: "Salvar nova senha" }).click()
    await expect(
      page.getByText("Pronto! Sua senha foi alterada").filter({ visible: true }),
    ).toBeVisible()
  })
})
