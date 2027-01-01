import type { Page } from "@playwright/test"
import { signUpVerified } from "./support/auth"
import { expect, test } from "./support/fixtures"

const nbsp = (s: string) => s.replace(/ /g, " ")

/** Screenshots for visual review: E2E_SHOTS=1 pnpm test:e2e e2e/cards.spec.ts */
async function shot(page: Page, name: string) {
  if (!process.env.E2E_SHOTS) return
  await page.screenshot({ path: `test-results/shots/${name}.png`, fullPage: true })
}

test("card purchase in installments, then paying the invoice", async ({ page }, info) => {
  const tag = info.project.name
  await signUpVerified(page, "cartao")

  await page.goto("/contas")
  await page.getByRole("button", { name: "Nova conta" }).click()
  let dialog = page.getByRole("dialog")
  await dialog.getByLabel("Nome").fill("Banco")
  await dialog.getByLabel("Saldo atual").pressSequentially("100000")
  await dialog.getByRole("button", { name: "Criar conta" }).click()
  await expect(dialog).toBeHidden()

  // New card
  await page.goto("/cartoes")
  await expect(page.getByText("Nenhum cartão cadastrado").filter({ visible: true })).toBeVisible()
  await page.getByRole("button", { name: "Novo cartão" }).first().click()
  dialog = page.getByRole("dialog", { name: "Novo cartão" })
  await dialog.getByLabel("Nome do cartão").fill("Roxinho")
  await dialog.getByLabel("Limite").pressSequentially("500000")
  await dialog.getByRole("button", { name: "Criar cartão" }).click()
  await expect(dialog).toBeHidden()

  // Purchase of R$ 300,00 in 3x on the card
  await page.getByRole("button", { name: "Nova compra" }).click()
  dialog = page.getByRole("dialog", { name: "Novo lançamento" })
  await expect(dialog.getByLabel("Pagou com")).toContainText("Roxinho")
  await page.keyboard.type("30000")
  await dialog
    .locator("label")
    .filter({ hasText: /^Compras$/ })
    .click()
  await dialog.getByLabel(/Descrição/).fill("Geladeira")
  await dialog.getByLabel("Parcelas").click()
  await page.getByRole("option", { name: "3x", exact: true }).click()
  await expect(dialog.getByText(/3x de R\$/)).toContainText(nbsp("3x de R$ 100,00"))
  await expect(dialog.getByRole("radio", { name: "Já paguei" })).toHaveCount(0)
  await shot(page, `${tag}-1-purchase`)
  await dialog.getByRole("button", { name: "Salvar", exact: true }).click()
  await expect(dialog).toBeHidden()

  // Current invoice has the 1st installment; the limit counts all three.
  const cards = page.getByRole("region", { name: "Cartões ativos" })
  await expect(cards).toContainText(nbsp("R$ 100,00"))
  await expect(cards).toContainText(nbsp("R$ 4.700,00"))
  await shot(page, `${tag}-2-cards`)

  // Invoice screen: pay it from the bank account.
  await cards.getByRole("link", { name: "Roxinho" }).click()
  await expect(page.getByRole("heading", { name: "Roxinho" })).toBeVisible()
  await expect(page.getByRole("button", { name: "Editar Geladeira (1/3)" })).toBeVisible()
  await page.getByRole("link", { name: "Próxima fatura" }).click()
  await expect(page.getByRole("button", { name: "Editar Geladeira (2/3)" })).toBeVisible()
  await page.getByRole("link", { name: "Fatura anterior" }).click()
  await expect(page.getByRole("button", { name: "Editar Geladeira (1/3)" })).toBeVisible()

  await page.getByRole("button", { name: "Pagar fatura" }).click()
  dialog = page.getByRole("dialog", { name: "Pagar fatura" })
  await expect(dialog.getByLabel("Quanto vai pagar?")).toHaveValue(nbsp("R$ 100,00"))
  await expect(dialog.getByLabel("Pagar com a conta")).toContainText("Banco")
  await shot(page, `${tag}-3-pay`)
  await dialog.getByRole("button", { name: "Confirmar pagamento" }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByText("Fatura paga!").filter({ visible: true })).toBeVisible()
  await expect(page.getByText("Paga", { exact: true }).filter({ visible: true })).toBeVisible()
  await shot(page, `${tag}-4-paid`)

  // The account went down by the payment; the purchase itself did not touch it.
  await page.goto("/contas")
  await expect(page.getByRole("region", { name: "Contas ativas" })).toContainText(nbsp("R$ 900,00"))

  // Editing an installment asks which ones; "all" changes the three.
  await page.goto("/transacoes?periodo=tudo")
  await page.getByRole("button", { name: "Editar Geladeira (2/3)" }).click()
  dialog = page.getByRole("dialog", { name: "Editar lançamento" })
  await dialog.getByLabel(/Descrição/).fill("Geladeira nova")
  await dialog.getByRole("button", { name: "Salvar alterações" }).click()
  await page.getByRole("alertdialog").getByRole("button", { name: "Todas as parcelas" }).click()
  await expect(page.getByRole("button", { name: /^Editar Geladeira nova/ })).toHaveCount(3)
  await shot(page, `${tag}-5-list`)
})
