import { expect, test } from "./support/fixtures"
import { signUpVerified } from "./support/auth"

test.describe("app shell", () => {
  test("landing page leads to sign-up, with Termos and Privacidade (spec 9)", async ({ page }) => {
    await page.goto("/")
    await expect(page.getByRole("heading", { level: 1 })).toContainText("dinheiro")
    await expect(page.getByRole("img", { name: /Tela inicial do Meu Saldo/ })).toBeVisible()

    const footer = page.getByRole("contentinfo")
    await footer.getByRole("link", { name: "Termos de Uso" }).click()
    await expect(page.getByRole("heading", { level: 1, name: "Termos de Uso" })).toBeVisible()
    await page
      .getByRole("contentinfo")
      .getByRole("link", { name: "Política de Privacidade" })
      .click()
    await expect(
      page.getByRole("heading", { level: 1, name: "Política de Privacidade" }),
    ).toBeVisible()
    await expect(page.getByRole("heading", { name: /Seus direitos/ })).toBeVisible()

    await page.goto("/")
    await page.getByRole("main").getByRole("link", { name: "Criar conta grátis" }).first().click()
    await expect(page).toHaveURL(/\/cadastro$/)
    await expect(page.getByRole("heading", { name: "Crie sua conta" })).toBeVisible()
    await expect(page.getByRole("link", { name: "Termos de Uso" })).toHaveAttribute(
      "href",
      "/termos",
    )
    await expect(page.getByRole("link", { name: "Política de Privacidade" })).toHaveAttribute(
      "href",
      "/privacidade",
    )
  })

  test("app pages require sign-in and come back after it", async ({ page }) => {
    await page.goto("/transacoes")
    await expect(page).toHaveURL(/\/entrar\?next=%2Ftransacoes$/)
  })

  test("quick add opens with the + button", async ({ page, isMobile }) => {
    await signUpVerified(page, "quickadd")
    await page.goto("/inicio")
    if (isMobile) {
      await page
        .getByRole("navigation", { name: "Navegação principal" })
        .getByRole("button", { name: "Novo lançamento" })
        .click()
    } else {
      // The shortcut works once the page is hydrated; retry until it does.
      await expect(async () => {
        await page.keyboard.press("n")
        await expect(page.getByRole("dialog")).toBeVisible({ timeout: 1000 })
      }).toPass()
    }
    await expect(page.getByRole("dialog")).toContainText("Novo lançamento")
  })

  test("theme preference persists without flash", async ({ page }) => {
    await signUpVerified(page, "theme")
    await page.goto("/configuracoes/preferencias")
    await page.getByRole("button", { name: "Escuro" }).click()
    await expect(page.locator("html")).toHaveClass(/dark/)
    await page.reload()
    // The theme class is applied by the nonce'd inline script before hydration.
    await expect(page.locator("html")).toHaveClass(/dark/)
    await page.getByRole("button", { name: "Claro" }).click()
    await expect(page.locator("html")).toHaveClass(/light/)
  })

  test("design page is hidden in production", async ({ page }) => {
    const response = await page.goto("/design")
    expect(response?.status()).toBe(404)
  })

  test("sends security headers and a nonce-based CSP", async ({ page }) => {
    const errors: string[] = []
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text())
    })
    const response = await page.goto("/entrar")
    const headers = response!.headers()
    expect(headers["content-security-policy"]).toMatch(
      /script-src 'self' 'nonce-[^']+' 'strict-dynamic'/,
    )
    expect(headers["x-frame-options"]).toBe("DENY")
    expect(headers["x-content-type-options"]).toBe("nosniff")
    expect(headers["x-powered-by"]).toBeUndefined()
    await expect(page.getByRole("button", { name: "Entrar" })).toBeEnabled()
    expect(errors.filter((e) => /Content Security Policy|CSP/i.test(e))).toEqual([])
  })
})
