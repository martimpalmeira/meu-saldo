import type { Page } from "@playwright/test"
import { signUpVerified } from "./support/auth"
import { expect, test } from "./support/fixtures"

/** Tabs through the page and returns every focused element without a visible focus indicator. */
async function tabThrough(page: Page, steps: number) {
  const invisible: string[] = []
  for (let i = 0; i < steps; i++) {
    await page.keyboard.press("Tab")
    await page.waitForTimeout(160) // focus ring transitions (150–250ms)
    const info = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null
      if (!el || el === document.body) return null
      const s = getComputedStyle(el)
      const r = el.getBoundingClientRect()
      const ring =
        (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) ||
        (s.boxShadow !== "none" && s.boxShadow !== "") ||
        // Some rows show focus with a background change instead of a ring.
        (el.matches(":focus-visible") && s.backgroundColor !== "rgba(0, 0, 0, 0)")
      return {
        label: `${el.tagName.toLowerCase()} "${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 40)}"`,
        ring,
        onScreen: r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < window.innerHeight,
      }
    })
    if (info && (!info.ring || !info.onScreen))
      invisible.push(`${info.label} ring=${info.ring} onScreen=${info.onScreen}`)
  }
  return invisible
}

test("keyboard: skip link and visible focus on public and app pages (spec 2/9)", async ({
  page,
}) => {
  test.setTimeout(120_000)
  await page.goto("/")
  expect(await tabThrough(page, 12)).toEqual([])

  await signUpVerified(page, "keyboard")
  await page.goto("/inicio")
  await page.keyboard.press("Tab")
  const skip = page.getByRole("link", { name: "Pular para o conteúdo" })
  await expect(skip).toBeFocused()
  await expect(skip).toBeInViewport()
  await page.keyboard.press("Enter")
  await expect(page.locator("main#conteudo")).toBeFocused()

  for (const path of ["/inicio", "/transacoes", "/relatorios", "/configuracoes"]) {
    await page.goto(path)
    expect(await tabThrough(page, 25), path).toEqual([])
  }
})
