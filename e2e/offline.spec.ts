import type { Page } from "@playwright/test"
import { signUpVerified } from "./support/auth"
import { expect, test } from "./support/fixtures"

/** Screenshots for visual review: E2E_SHOTS=1 pnpm test:e2e e2e/offline.spec.ts */
async function shot(page: Page, name: string) {
  if (!process.env.E2E_SHOTS) return
  await page.waitForTimeout(500)
  await page.screenshot({
    path: `test-results/shots/${name}-${test.info().project.name}.png`,
  })
}

async function createAccount(page: Page, name: string) {
  await page.goto("/contas")
  await page.getByRole("button", { name: "Nova conta" }).click()
  const dialog = page.getByRole("dialog")
  await dialog.getByLabel("Nome").fill(name)
  await dialog.getByRole("button", { name: "Criar conta" }).click()
  await expect(dialog).toBeHidden()
}

async function record(page: Page, digits: string, description: string) {
  await page.getByRole("button", { name: "Novo lançamento" }).first().click()
  const dialog = page.getByRole("dialog", { name: "Novo lançamento" })
  await expect(dialog.getByLabel("Quanto você gastou?")).toBeFocused()
  await page.keyboard.type(digits)
  await dialog
    .locator("label")
    .filter({ hasText: /^Alimentação$/ })
    .click()
  await dialog.getByLabel(/Descrição/).fill(description)
  await dialog.getByRole("button", { name: "Salvar", exact: true }).click()
  await expect(dialog).toBeHidden()
}

/** Signed in, one account, page controlled by the service worker, names kept on the device. */
async function readyForOffline(page: Page, tag: string) {
  const errors: string[] = []
  page.on("pageerror", (e) => errors.push(e.message))
  const email = await signUpVerified(page, tag)
  await createAccount(page, "Carteira")
  // The new account is known by the device without reloading anything.
  await expect.poll(() => stored(page).then((s) => s.names)).toBe(1)
  await page.goto("/inicio")
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined))
  await page.reload()
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
  return { email, errors }
}

/** What IndexedDB holds: number of waiting entries and of account names. */
const stored = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<{ entries: number; names: number }>((resolve, reject) => {
        const open = indexedDB.open("meu-saldo-offline", 1)
        open.onerror = () => reject(open.error)
        open.onupgradeneeded = () => {
          open.result.createObjectStore("entries", { keyPath: "clientId" })
          open.result.createObjectStore("snapshot")
        }
        open.onsuccess = () => {
          const tx = open.result.transaction(["entries", "snapshot"])
          const entries = tx.objectStore("entries").count()
          const names = tx.objectStore("snapshot").get("current")
          tx.oncomplete = () => {
            open.result.close()
            resolve({ entries: entries.result, names: names.result?.data.accounts.length ?? 0 })
          }
        }
      }),
  )

test("records without internet, app open or just opened, and sends once when it returns", async ({
  page,
  context,
}) => {
  const { errors } = await readyForOffline(page, "offline")

  // 1. The connection drops with the app open.
  await context.setOffline(true)
  await expect(
    page.getByText("Você está sem internet. Pode lançar normalmente").filter({ visible: true }),
  ).toBeVisible()
  await record(page, "1550", "Pão na feira")
  await expect(page.getByText("Guardado no aparelho.").filter({ visible: true })).toBeVisible()
  await expect(
    page.getByText(/1 lançamento aguardando a conexão voltar/).filter({ visible: true }),
  ).toBeVisible()
  await page.getByRole("button", { name: "Ver", exact: true }).click()
  const list = page.getByRole("dialog", { name: "Aguardando internet" })
  await expect(list.getByText("Pão na feira")).toBeVisible()
  await expect(list.getByText(/Alimentação · Carteira/)).toBeVisible()
  await shot(page, "offline-list")
  await page.keyboard.press("Escape")

  // 2. The app is opened without internet.
  await page.goto("/transacoes").catch(() => undefined)
  await expect(page.getByRole("heading", { name: "Você está sem internet" })).toBeVisible()
  await expect(page.getByText("Pão na feira").filter({ visible: true })).toBeVisible()
  await record(page, "700", "Água de coco")
  await expect(page.getByText("Água de coco").filter({ visible: true })).toBeVisible()
  await record(page, "9900", "Engano")
  await page.getByRole("button", { name: "Excluir Engano" }).click()
  await expect(page.getByText("Engano")).toBeHidden()
  await shot(page, "offline-page")

  // 3. It comes back: sent alone, once each, and the page the user wanted opens.
  await context.setOffline(false)
  await expect(page.getByRole("heading", { name: "Transações", level: 1 })).toBeVisible()
  await expect(page.getByRole("button", { name: "Editar Pão na feira" })).toHaveCount(1)
  await expect(page.getByRole("button", { name: "Editar Água de coco" })).toHaveCount(1)
  await expect(page.getByRole("region", { name: "Totais do filtro" })).toContainText(
    "2 lançamentos",
  )
  await expect.poll(() => stored(page)).toEqual({ entries: 0, names: 1 })
  expect(errors).toEqual([])
})

test("an answer lost on the way never duplicates the transaction", async ({ page }) => {
  await readyForOffline(page, "offline-perdida")
  await page.goto("/transacoes")
  // The server saves, but the browser never hears back.
  let lost = 0
  await page.route("**/transacoes", async (route) => {
    if (route.request().method() !== "POST" || lost > 0) return route.fallback()
    lost += 1
    await route.fetch()
    await route.abort("connectionreset")
  })
  await record(page, "4200", "Gasolina")
  await expect.poll(() => stored(page).then((s) => s.entries)).toBe(0)
  expect(lost).toBe(1)
  await page.reload()
  await expect(page.getByRole("button", { name: "Editar Gasolina" })).toHaveCount(1)
  await expect(page.getByRole("region", { name: "Totais do filtro" })).toContainText("1 lançamento")
})

test("signing out erases the names, keeps unsent entries for their owner only", async ({
  page,
}) => {
  // page.route does not see the service worker, which would deliver the entry on its own.
  await page.addInitScript(() => {
    const manager = (window as unknown as { SyncManager?: { prototype: { register: unknown } } })
      .SyncManager
    if (manager) manager.prototype.register = () => Promise.resolve()
  })
  await readyForOffline(page, "offline-sair")
  // The page is online, but the entries cannot be delivered.
  await page.route("**/api/lancamentos", (route) =>
    route.request().method() === "POST" ? route.abort() : route.fallback(),
  )
  await page.route("**/inicio", (route) =>
    route.request().method() === "POST" &&
    (route.request().postData() ?? "").includes("Segredo da Ana")
      ? route.abort()
      : route.fallback(),
  )
  await record(page, "5000", "Segredo da Ana")
  await expect.poll(() => stored(page).then((s) => s.entries)).toBe(1)

  await page.getByRole("button", { name: /abrir menu da conta/ }).click()
  await page.getByRole("menuitem", { name: "Sair" }).click()
  const confirm = page.getByRole("alertdialog", { name: "Sair com lançamentos por enviar?" })
  await shot(page, "offline-signout")
  await confirm.getByRole("button", { name: "Sair mesmo assim" }).click()
  await expect(page).toHaveURL(/\/entrar/)
  await expect.poll(() => stored(page)).toEqual({ entries: 1, names: 0 })
  await page.unrouteAll({ behavior: "ignoreErrors" })

  // Someone else on the same device neither sees nor sends it.
  await signUpVerified(page, "offline-outro")
  await page.goto("/transacoes")
  await expect(page.getByRole("heading", { name: "Transações", level: 1 })).toBeVisible()
  await page.waitForTimeout(1000)
  await expect(page.getByText("Segredo da Ana")).toHaveCount(0)
  expect((await stored(page)).entries).toBe(1)
})
