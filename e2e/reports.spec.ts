import type { Page } from "@playwright/test"
import { signUpVerified } from "./support/auth"
import { expect, test } from "./support/fixtures"

const nbsp = (s: string) => s.replace(/ /g, " ")

/** Screenshots for visual review: E2E_SHOTS=1 pnpm test:e2e e2e/reports.spec.ts */
async function shot(page: Page, name: string) {
  if (!process.env.E2E_SHOTS) return
  await page.waitForTimeout(400)
  await page.screenshot({ path: `test-results/shots/${name}.png`, fullPage: true })
}

test("expense shows up on the home screen and in the reports", async ({ page }, info) => {
  const tag = info.project.name
  await signUpVerified(page, "relatorio")
  await page.goto("/contas")
  await page.getByRole("button", { name: "Nova conta" }).click()
  const accountDialog = page.getByRole("dialog")
  await accountDialog.getByLabel("Nome").fill("Banco")
  await accountDialog.getByLabel("Saldo atual").pressSequentially("300000")
  await accountDialog.getByRole("button", { name: "Criar conta" }).click()
  await expect(accountDialog).toBeHidden()

  await page.goto("/relatorios")
  await expect(page.getByRole("heading", { name: "Nada neste período" })).toBeVisible()

  await page.goto("/inicio")
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    /^(Bom dia|Boa tarde|Boa noite), /,
  )
  await page.getByRole("button", { name: "Novo lançamento" }).first().click()
  const dialog = page.getByRole("dialog", { name: "Novo lançamento" })
  await expect(dialog.getByLabel("Quanto você gastou?")).toBeFocused()
  await page.keyboard.type("12345")
  await dialog
    .locator("label")
    .filter({ hasText: /^Alimentação$/ })
    .click()
  await dialog.getByLabel(/Descrição/).fill("Mercado do mês")
  await dialog.getByRole("button", { name: "Salvar", exact: true }).click()
  await expect(dialog).toBeHidden()

  // Home: totals, the donut legend links to the filtered list, last transactions.
  const summary = page.getByRole("region", { name: "Resumo do mês" })
  await expect(summary.getByText(nbsp("R$ 123,45"), { exact: true })).toBeVisible()
  const legend = page.getByRole("list", { name: "Despesas por categoria" })
  await expect(legend.getByRole("link", { name: /^Alimentação: R\$/ })).toBeVisible()
  await expect(page.getByRole("button", { name: "Editar Mercado do mês" })).toBeVisible()
  await shot(page, `${tag}-home`)
  await legend.getByRole("link", { name: /^Alimentação: R\$/ }).click()
  await expect(page).toHaveURL(/\/transacoes\?mes=\d{4}-\d{2}&tipo=despesa&categoria=/)
  await expect(page.getByRole("button", { name: "Editar Mercado do mês" })).toBeVisible()

  // Reports: month by default, then quarter, year and a custom range.
  await page.goto("/relatorios")
  await expect(page.getByRole("region", { name: "Despesas por categoria" })).toBeVisible()
  const sources = page.getByRole("region", { name: "Gastos por conta e cartão" })
  const bank = sources.getByRole("group").filter({ hasText: "Banco" })
  await expect(bank.getByText("Conta corrente")).toBeVisible()
  await expect(bank.getByText("Com o que foi gasto")).toBeHidden()
  await bank.getByText("Banco", { exact: true }).click()
  await expect(bank.getByText("Com o que foi gasto")).toBeVisible()
  await expect(bank.getByText("Alimentação", { exact: true })).toBeVisible()
  await expect(bank.getByText("1 lançamento", { exact: true })).toBeVisible()
  await expect(bank.getByRole("link", { name: "Ver lançamentos de Banco" })).toHaveAttribute(
    "href",
    /\/transacoes\?mes=\d{4}-\d{2}&conta=/,
  )
  await expect(page.getByRole("region", { name: "Evolução" })).toBeVisible()
  await expect(page.getByRole("region", { name: "Calendário de gastos" })).toBeVisible()
  const top = page.getByRole("region", { name: "Maiores despesas" })
  await expect(top.getByText("Mercado do mês")).toBeVisible()
  await expect(top.getByText(nbsp("R$ 123,45"))).toBeVisible()
  await shot(page, `${tag}-report`)

  const periodNav = page.getByRole("navigation", { name: "Período do relatório" })
  await page.getByRole("link", { name: "Trimestre" }).click()
  await expect(page).toHaveURL(/periodo=trimestre/)
  await expect(periodNav.getByText(/º trimestre de \d{4}/)).toBeVisible()
  await expect(
    page.getByRole("region", { name: "Maiores despesas" }).getByText("Mercado do mês"),
  ).toBeVisible()
  await page.getByRole("link", { name: "Período anterior" }).click()
  await expect(page.getByRole("heading", { name: "Nada neste período" })).toBeVisible()

  await page.getByRole("link", { name: "Ano" }).click()
  await expect(page).toHaveURL(/periodo=ano/)
  await page.getByRole("link", { name: "Personalizado" }).click()
  await expect(page.getByLabel("De", { exact: true })).toBeVisible()
  await page.getByLabel("De", { exact: true }).fill("2020-01-01")
  await page.getByLabel("Até", { exact: true }).fill("2020-01-31")
  await page.getByRole("button", { name: "Aplicar" }).click()
  await expect(page).toHaveURL(/de=2020-01-01&ate=2020-01-31/)
  await expect(periodNav.getByText("01/01/2020 a 31/01/2020")).toBeVisible()
  await expect(page.getByRole("heading", { name: "Nada neste período" })).toBeVisible()
})
