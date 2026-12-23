import type { Page } from "@playwright/test"
import { signUpVerified } from "./support/auth"
import { expect, test } from "./support/fixtures"

/** Screenshots for visual review: E2E_SHOTS=1 pnpm test:e2e e2e/pwa.spec.ts */
async function shot(page: Page, name: string) {
  if (!process.env.E2E_SHOTS) return
  await page.waitForTimeout(400)
  await page.screenshot({ path: `test-results/shots/${name}.png` })
}

test("installable PWA: manifest, icons, service worker, offline page (spec 9)", async ({
  page,
  context,
}) => {
  const manifest = await (await page.request.get("/manifest.webmanifest")).json()
  expect(manifest).toMatchObject({ name: "Meu Saldo", display: "standalone", start_url: "/inicio" })
  for (const icon of manifest.icons as { src: string; sizes: string }[]) {
    const res = await page.request.get(icon.src)
    expect(res.ok(), icon.src).toBe(true)
    expect(res.headers()["content-type"]).toBe("image/png")
  }
  expect(manifest.icons.some((i: { purpose: string }) => i.purpose === "maskable")).toBe(true)

  await signUpVerified(page, "pwa")
  await page.goto("/inicio")
  // iOS: home screen capable + launch screens.
  await expect(page.locator('link[rel="apple-touch-startup-image"]')).toHaveCount(12)
  const splash = await page
    .locator('link[rel="apple-touch-startup-image"]')
    .first()
    .getAttribute("href")
  expect((await page.request.get(splash!)).headers()["content-type"]).toBe("image/png")

  const caches = await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready
    const out: string[] = []
    for (const key of await window.caches.keys()) {
      const cache = await window.caches.open(key)
      for (const req of await cache.keys()) out.push(new URL(req.url).pathname)
    }
    return { active: reg.active?.state, urls: out }
  })
  expect(caches.active).toBe("activated")
  expect(caches.urls).toContain("/offline")
  // Privacy: no page with financial data and no API response is ever stored on the device.
  for (const url of caches.urls) {
    expect(url === "/offline" || /^\/(_next\/static|icons|splash|logo\.svg)/.test(url), url).toBe(
      true,
    )
  }

  // Without internet, any page shows the friendly offline page.
  await page.reload() // make sure this page is controlled by the service worker
  await context.setOffline(true)
  await page.goto("/relatorios").catch(() => undefined)
  await expect(page.getByRole("heading", { name: "Você está sem internet" })).toBeVisible()
  await expect(page.getByRole("link", { name: "Tentar de novo" })).toBeVisible()
  await shot(page, `offline-${test.info().project.name}`)
  await context.setOffline(false)
  // It opens the page the user wanted by itself; the button is there for when it does not.
  await expect(page.getByRole("heading", { name: "Relatórios", level: 1 })).toBeVisible()
  await expect(page).toHaveURL(/\/relatorios$/)
})

test.describe("install invitation on iPhone (Safari has no install dialog)", () => {
  test.use({
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
  })

  test("explains the Safari steps and remembers 'Agora não'", async ({ page }) => {
    await signUpVerified(page, "pwa-ios")
    await page.goto("/inicio")
    const banner = page.getByRole("region", { name: "Instalar o app" })
    await expect(banner).toBeVisible()
    await shot(page, `install-banner-${test.info().project.name}`)
    await banner.getByRole("button", { name: "Como instalar" }).click()
    const dialog = page.getByRole("dialog", { name: "Instalar no iPhone" })
    await expect(dialog.getByText("Adicionar à Tela de Início")).toBeVisible()
    await shot(page, `install-dialog-${test.info().project.name}`)
    await page.keyboard.press("Escape")
    await banner.getByRole("button", { name: "Agora não" }).click()
    await expect(banner).toBeHidden()
    await page.reload()
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
    await expect(page.getByRole("region", { name: "Instalar o app" })).toBeHidden()
  })
})
