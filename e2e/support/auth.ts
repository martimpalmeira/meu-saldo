import { readdir, readFile } from "node:fs/promises"
import { join } from "node:path"
import { expect, type Page } from "@playwright/test"

export const PASSWORD = "uma frase bem longa 42!"
const OUTBOX = join(process.cwd(), ".mail-outbox")

type Mail = { to: string; template: string; subject: string; action?: { url: string } }

export function uniqueEmail(tag: string) {
  return `e2e.${tag}.${Date.now()}.${Math.random().toString(36).slice(2, 7)}@exemplo.com.br`
}

/** Waits for the server (MAIL_TRANSPORT=file) to "send" an e-mail and returns it. */
export async function waitForMail(to: string, template: string): Promise<Mail> {
  let found: Mail | undefined
  await expect
    .poll(
      async () => {
        const files = await readdir(OUTBOX).catch(() => [] as string[])
        for (const f of files.sort().reverse()) {
          if (!f.endsWith(".json")) continue
          let mail: Mail
          try {
            mail = JSON.parse(await readFile(join(OUTBOX, f), "utf8")) as Mail
          } catch {
            continue // still being written: the next poll reads it
          }
          if (mail.to === to && mail.template === template) {
            found = mail
            return true
          }
        }
        return false
      },
      { timeout: 10_000 },
    )
    .toBe(true)
  return found!
}

/**
 * Creates a confirmed account through the real API + e-mail link; the page ends signed in.
 * By default the onboarding is skipped, so the page can go straight to the app.
 */
export async function signUpVerified(page: Page, tag = "user", { onboarding = false } = {}) {
  const email = uniqueEmail(tag)
  const res = await page.request.post("/api/auth/sign-up/email", {
    data: {
      name: "Teste E2E",
      email,
      password: PASSWORD,
      callbackURL: "/verificar-email/confirmado",
    },
  })
  expect(res.ok()).toBe(true)
  const mail = await waitForMail(email, "verifyEmail")
  await page.goto(mail.action!.url)
  await expect(page.getByRole("heading", { name: "E-mail confirmado!" })).toBeVisible()
  if (!onboarding) await skipOnboarding(page)
  return email
}

/** Opens the onboarding and leaves it with "Pular configuração" (marks it as done). */
export async function skipOnboarding(page: Page) {
  await page.goto("/onboarding")
  await page.getByRole("button", { name: "Pular configuração" }).click()
  await expect(page).toHaveURL(/\/inicio$/)
}
