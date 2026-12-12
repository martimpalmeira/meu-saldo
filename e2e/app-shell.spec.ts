import { expect, test } from "@playwright/test"

test.describe("app shell", () => {
  test("landing page leads to the app", async ({ page }) => {
    await page.goto("/")
    await expect(page.getByRole("heading", { level: 1 })).toContainText("dinheiro")
    await page.getByRole("link", { name: "Começar agora" }).click()
    await expect(page).toHaveURL(/\/inicio$/)
    await expect(page.getByRole("heading", { name: "Olá!" })).toBeVisible()
  })

  test("quick add opens with the + button", async ({ page, isMobile }) => {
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
    await expect(page.getByRole("dialog")).toBeVisible()
    await expect(page.getByRole("dialog")).toContainText("Novo lançamento")
  })

  test("theme preference persists without flash", async ({ page }) => {
    await page.goto("/configuracoes")
    await page.getByRole("button", { name: "Escuro" }).click()
    await expect(page.locator("html")).toHaveClass(/dark/)
    await page.reload()
    // The theme class is applied by the inline script before hydration.
    await expect(page.locator("html")).toHaveClass(/dark/)
    await page.getByRole("button", { name: "Claro" }).click()
    await expect(page.locator("html")).toHaveClass(/light/)
  })

  test("design page is hidden in production", async ({ page }) => {
    const response = await page.goto("/design")
    expect(response?.status()).toBe(404)
  })
})
