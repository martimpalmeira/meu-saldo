import type { Page } from "@playwright/test"
import { signUpVerified } from "./support/auth"
import { expect, test } from "./support/fixtures"

const nbsp = (s: string) => s.replace(/ /g, "\u00a0")

async function createAccount(page: Page, name: string, digits: string) {
  await page.goto("/contas")
  await page.getByRole("button", { name: "Nova conta" }).click()
  const dialog = page.getByRole("dialog")
  await dialog.getByLabel("Nome").fill(name)
  await dialog.getByLabel("Saldo atual").pressSequentially(digits)
  await dialog.getByRole("button", { name: "Criar conta" }).click()
  await expect(dialog).toBeHidden()
}

/** Opens quick add with the N shortcut and records an expense. */
async function addExpense(page: Page, digits: string, category: string, description?: string) {
  await page.keyboard.press("n")
  const dialog = page.getByRole("dialog", { name: "Novo lançamento" })
  await expect(dialog.getByLabel("Quanto você gastou?")).toBeFocused()
  await page.keyboard.type(digits)
  await dialog
    .locator("label")
    .filter({ hasText: new RegExp(`^${category}$`) })
    .click()
  if (description) await dialog.getByLabel(/Descrição/).fill(description)
  await dialog.getByRole("button", { name: "Salvar", exact: true }).click()
  await expect(dialog).toBeHidden()
}

test.describe("transactions", () => {
  test("records an expense in a few taps and sees it on the dashboard", async ({ page }) => {
    await signUpVerified(page, "lancar")
    await createAccount(page, "Banco", "100000")
    await page.goto("/inicio")

    // The "+" button: amount is focused, account and date already filled in.
    await page.getByRole("button", { name: "Novo lançamento" }).first().click()
    const dialog = page.getByRole("dialog", { name: "Novo lançamento" })
    const amount = dialog.getByLabel("Quanto você gastou?")
    await expect(amount).toBeFocused()
    // 1. amount, 2. category, 3. save
    await page.keyboard.type("1990")
    await expect(amount).toHaveValue(nbsp("R$ 19,90"))
    await dialog
      .locator("label")
      .filter({ hasText: /^Alimentação$/ })
      .click()
    await dialog.getByRole("button", { name: "Salvar", exact: true }).click()

    await expect(dialog).toBeHidden()
    await expect(page.getByText("Despesa registrada!").filter({ visible: true })).toBeVisible()
    const summary = page.getByRole("region", { name: "Resumo do mês" })
    await expect(summary).toContainText(nbsp("R$ 980,10")) // 1.000,00 − 19,90
    await expect(summary).toContainText(nbsp("R$ 19,90")) // despesas do mês
    const recent = page.getByRole("region", { name: "Últimas transações" })
    await expect(recent.getByRole("button", { name: "Editar Alimentação" })).toContainText(
      nbsp("R$ 19,90"),
    )

    await page.goto("/transacoes")
    await expect(page.getByRole("button", { name: "Editar Alimentação" })).toBeVisible()
    await expect(page.getByRole("region", { name: "Totais do filtro" })).toContainText(
      "1 lançamento",
    )
  })

  test("filters live in the URL, rows can be edited and deletions undone", async ({ page }) => {
    await signUpVerified(page, "filtros")
    await createAccount(page, "Banco", "50000")
    await page.goto("/transacoes")
    await expect(page.getByText(/Nenhum lançamento em/).filter({ visible: true })).toBeVisible()

    await addExpense(page, "1250", "Alimentação", "Café da manhã")
    await addExpense(page, "8000", "Transporte", "Combustível")
    await expect(page.getByRole("button", { name: /^Editar / })).toHaveCount(2)

    // Accent-insensitive search goes to the URL and survives a reload.
    await page.getByRole("searchbox", { name: "Buscar lançamentos" }).fill("cafe")
    await expect(page).toHaveURL(/busca=cafe/)
    await expect(page.getByRole("button", { name: /^Editar / })).toHaveCount(1)
    await page.reload()
    await expect(page.getByRole("searchbox", { name: "Buscar lançamentos" })).toHaveValue("cafe")
    await expect(page.getByRole("button", { name: "Editar Café da manhã" })).toBeVisible()
    await expect(page.getByRole("button", { name: "Editar Combustível" })).toHaveCount(0)

    await page.getByRole("button", { name: "Limpar filtros" }).first().click()
    await expect(page).not.toHaveURL(/busca=/)
    await expect(page.getByRole("button", { name: /^Editar / })).toHaveCount(2)

    // Edit: change the amount.
    await page.getByRole("button", { name: "Editar Combustível" }).click()
    const dialog = page.getByRole("dialog", { name: "Editar lançamento" })
    const amount = dialog.getByLabel("Quanto você gastou?")
    await expect(amount).toHaveValue(nbsp("R$ 80,00"))
    await amount.press("Backspace")
    await expect(amount).toHaveValue(nbsp("R$ 8,00"))
    await dialog.getByRole("button", { name: "Salvar alterações" }).click()
    await expect(dialog).toBeHidden()
    await expect(page.getByRole("button", { name: "Editar Combustível" })).toContainText(
      nbsp("R$ 8,00"),
    )

    // Bulk delete, then undo.
    await page.getByRole("checkbox", { name: "Selecionar Café da manhã" }).check()
    const toolbar = page.getByRole("toolbar", { name: "Ações com os selecionados" })
    await expect(toolbar).toContainText("1 selecionado")
    await toolbar.getByRole("button", { name: "Excluir" }).click()
    await expect(page.getByRole("button", { name: "Editar Café da manhã" })).toHaveCount(0)
    await page
      .locator("[data-sonner-toast]")
      .filter({ hasText: "Lançamento excluído." })
      .getByRole("button", { name: "Desfazer" })
      .click()
    await expect(
      page.getByText("Pronto, voltou para a lista.").filter({ visible: true }),
    ).toBeVisible()
    await expect(page.getByRole("button", { name: "Editar Café da manhã" })).toBeVisible()
  })

  test("a transfer moves money between accounts without counting as expense", async ({ page }) => {
    await signUpVerified(page, "transferencia")
    await createAccount(page, "Banco", "100000")
    await createAccount(page, "Carteira", "0")

    await page.getByRole("button", { name: "Transferir" }).click()
    const dialog = page.getByRole("dialog", { name: "Novo lançamento" })
    await expect(dialog.getByRole("radio", { name: "Transferência" })).toBeChecked()
    await dialog.getByLabel("Quanto você transferiu?").pressSequentially("20000")
    await expect(dialog.getByLabel("Sai de")).toContainText("Banco")
    await expect(dialog.getByLabel("Vai para")).toContainText("Carteira")
    await dialog.getByRole("button", { name: "Salvar", exact: true }).click()
    await expect(dialog).toBeHidden()

    const cards = page.getByRole("region", { name: "Contas ativas" })
    await expect(cards.getByText(nbsp("R$ 800,00"))).toBeVisible()
    await expect(cards.getByText(nbsp("R$ 200,00"))).toBeVisible()

    await page.goto("/inicio")
    const summary = page.getByRole("region", { name: "Resumo do mês" })
    await expect(summary).toContainText(nbsp("R$ 1.000,00")) // total unchanged
    await page.goto("/transacoes?tipo=despesa")
    await expect(
      page.getByText("Nada encontrado com esses filtros").filter({ visible: true }),
    ).toBeVisible()
  })
})
