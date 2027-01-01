import type { Page } from "@playwright/test"
import { signUpVerified } from "./support/auth"
import { expect, test } from "./support/fixtures"

const nbsp = (s: string) => s.replace(/ /g, " ")

/** Screenshots for visual review: E2E_SHOTS=1 pnpm test:e2e e2e/planning.spec.ts */
async function shot(page: Page, name: string) {
  if (!process.env.E2E_SHOTS) return
  await page.screenshot({ path: `test-results/shots/${name}.png`, fullPage: true })
}

async function addExpense(page: Page, typed: string, description: string) {
  await page.goto("/transacoes")
  await page.getByRole("button", { name: "Novo lançamento" }).first().click()
  const dialog = page.getByRole("dialog", { name: "Novo lançamento" })
  await expect(dialog.getByLabel("Quanto você gastou?")).toBeFocused()
  await page.keyboard.type(typed)
  await dialog
    .locator("label")
    .filter({ hasText: /^Alimentação$/ })
    .click()
  await dialog.getByLabel(/Descrição/).fill(description)
  await dialog.getByRole("button", { name: "Salvar", exact: true }).click()
  await expect(dialog).toBeHidden()
}

test("create a budget, go past 80% and get exactly one alert", async ({ page }, info) => {
  const tag = info.project.name
  await signUpVerified(page, "orcamento")
  await page.goto("/contas")
  await page.getByRole("button", { name: "Nova conta" }).click()
  const accountDialog = page.getByRole("dialog")
  await accountDialog.getByLabel("Nome").fill("Banco")
  await accountDialog.getByLabel("Saldo atual").pressSequentially("500000")
  await accountDialog.getByRole("button", { name: "Criar conta" }).click()
  await expect(accountDialog).toBeHidden()

  await page.goto("/orcamentos")
  await expect(page.getByText("Nenhum orçamento neste mês").filter({ visible: true })).toBeVisible()
  await page.getByRole("button", { name: "Definir orçamento de Alimentação" }).click()
  const dialog = page.getByRole("dialog", { name: "Orçamento de Alimentação" })
  await expect(dialog.getByLabel("Quanto quer gastar no mês?")).toBeFocused()
  await page.keyboard.type("50000")
  await dialog.getByRole("button", { name: "Salvar" }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByText("Orçamento salvo.").filter({ visible: true })).toBeVisible()
  await expect(page.getByRole("button", { name: "Editar orçamento de Alimentação" })).toBeVisible()

  await addExpense(page, "30000", "Mercado")
  await expect(page.getByRole("link", { name: "Notificações", exact: true })).toBeVisible()

  // 300 + 120 = 84% of R$ 500,00: one alert, and only one after another expense.
  await addExpense(page, "12000", "Feira")
  await expect(page.getByRole("link", { name: "Notificações: 1 não lida" })).toBeVisible()
  await addExpense(page, "1000", "Padaria")
  await expect(page.getByRole("link", { name: "Notificações: 1 não lida" })).toBeVisible()

  await page.goto("/orcamentos")
  await expect(page.getByText("86%").filter({ visible: true })).toBeVisible()
  await expect(page.getByText(nbsp("R$ 430,00")).filter({ visible: true }).first()).toBeVisible()
  await expect(page.getByText(/Pode gastar R\$/).filter({ visible: true })).toBeVisible()
  await shot(page, `${tag}-budgets`)

  await page.getByRole("link", { name: "Notificações: 1 não lida" }).click()
  await expect(page).toHaveURL(/\/notificacoes$/)
  const alert = page.getByRole("button", { name: /84% do orçamento de Alimentação/ })
  await expect(alert).toBeVisible()
  await shot(page, `${tag}-notifications`)
  await alert.click()
  await expect(page).toHaveURL(/\/orcamentos\?mes=\d{4}-\d{2}$/)
  await expect(page.getByRole("link", { name: "Notificações", exact: true })).toBeVisible()
})

test("goal: save until it is achieved, withdraw and see the history", async ({ page }, info) => {
  const tag = info.project.name
  await signUpVerified(page, "meta")
  await page.goto("/metas")
  await expect(page.getByText("Nenhuma meta ainda").filter({ visible: true })).toBeVisible()
  await page.getByRole("button", { name: "Nova meta" }).click()
  let dialog = page.getByRole("dialog", { name: "Nova meta" })
  await dialog.getByLabel("Nome da meta").fill("Viagem")
  await dialog.getByLabel("Quanto quer juntar?").pressSequentially("100000")
  await dialog.getByRole("button", { name: "Criar meta" }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByText("Meta criada!").filter({ visible: true })).toBeVisible()
  await expect(page.getByRole("img", { name: "0% da meta Viagem" })).toBeVisible()

  await page.getByRole("button", { name: "Guardar", exact: true }).click()
  dialog = page.getByRole("dialog", { name: "Guardar na meta" })
  await page.keyboard.type("40000")
  await dialog.getByRole("button", { name: "Guardar" }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByRole("img", { name: "40% da meta Viagem" })).toBeVisible()
  await shot(page, `${tag}-goals`)

  await page.getByRole("button", { name: "Guardar", exact: true }).click()
  dialog = page.getByRole("dialog", { name: "Guardar na meta" })
  await page.keyboard.type("60000")
  await dialog.getByRole("button", { name: "Guardar" }).click()
  await expect(
    page.getByText("Parabéns! Você concluiu a meta “Viagem”.").filter({ visible: true }),
  ).toBeVisible()
  await expect(page.getByText("Concluídas (1)").filter({ visible: true })).toBeVisible()
  await expect(page.getByRole("link", { name: "Notificações: 1 não lida" })).toBeVisible()

  await page.getByRole("button", { name: "Retirar" }).click()
  dialog = page.getByRole("dialog", { name: "Retirar da meta" })
  await page.keyboard.type("10000")
  await dialog.getByRole("button", { name: "Retirar" }).click()
  await expect(page.getByText("Retirada registrada.").filter({ visible: true })).toBeVisible()
  await expect(page.getByRole("img", { name: "90% da meta Viagem" })).toBeVisible()

  await page.getByRole("button", { name: "Ações da meta Viagem" }).click()
  await page.getByRole("menuitem", { name: "Histórico" }).click()
  dialog = page.getByRole("dialog", { name: "Histórico" })
  await expect(dialog.getByText("Guardou")).toHaveCount(2)
  await expect(dialog.getByText("Retirou")).toHaveCount(1)
})
