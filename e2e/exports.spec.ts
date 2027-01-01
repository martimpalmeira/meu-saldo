import { readFile } from "node:fs/promises"
import type { Page } from "@playwright/test"
import { PASSWORD, signUpVerified } from "./support/auth"
import { expect, test } from "./support/fixtures"

/** Screenshots for visual review: E2E_SHOTS=1 pnpm test:e2e e2e/exports.spec.ts */
async function shot(page: Page, name: string) {
  if (!process.env.E2E_SHOTS) return
  await page.waitForTimeout(400)
  await page.screenshot({ path: `test-results/shots/${name}.png` })
}

async function addExpense(page: Page) {
  await page.goto("/contas")
  await page.getByRole("button", { name: "Nova conta" }).click()
  const accountDialog = page.getByRole("dialog")
  await accountDialog.getByLabel("Nome").fill("Banco")
  await accountDialog.getByLabel("Saldo atual").pressSequentially("300000")
  await accountDialog.getByRole("button", { name: "Criar conta" }).click()
  await expect(accountDialog).toBeHidden()

  await page.goto("/inicio")
  await page.getByRole("button", { name: "Novo lançamento" }).first().click()
  const dialog = page.getByRole("dialog", { name: "Novo lançamento" })
  await expect(dialog.getByLabel("Quanto você gastou?")).toBeFocused()
  await page.keyboard.type("12345")
  await dialog
    .locator("label")
    .filter({ hasText: /^Alimentação$/ })
    .click()
  await dialog.getByLabel(/Descrição/).fill("Mercado do mês; feira")
  await dialog.getByRole("button", { name: "Salvar", exact: true }).click()
  await expect(dialog).toBeHidden()
}

test("report PDF and CSV downloads (spec 8.4)", async ({ page }, info) => {
  await signUpVerified(page, "exporta")
  await addExpense(page)
  await page.goto("/relatorios")
  await expect(page.getByRole("region", { name: "Maiores despesas" })).toBeVisible()
  await shot(page, `${info.project.name}-report-header`)

  const [pdf] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Baixar PDF" }).click(),
  ])
  expect(pdf.suggestedFilename()).toMatch(/^meu-saldo-relatorio-\d{4}-\d{2}\.pdf$/)
  const pdfBytes = await readFile((await pdf.path())!)
  expect(pdfBytes.subarray(0, 5).toString()).toBe("%PDF-")
  expect(pdfBytes.length).toBeGreaterThan(10_000)

  const [csv] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Transações (CSV)" }).click(),
  ])
  expect(csv.suggestedFilename()).toMatch(/^meu-saldo-transacoes-\d{4}-\d{2}\.csv$/)
  const text = await readFile((await csv.path())!, "utf8")
  expect(text.charCodeAt(0)).toBe(0xfeff)
  const [header, row] = text.slice(1).split("\r\n")
  expect(header).toMatch(/^Data;Data no relatório;Descrição;Tipo;Categoria;/)
  expect(row).toContain('"Mercado do mês; feira";Despesa;Alimentação;')
  expect(row).toContain(";-123,45;Pago;")

  // Another period has its own file name.
  await page.getByRole("link", { name: "Ano" }).click()
  await expect(page).toHaveURL(/periodo=ano/)
  const [yearly] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Baixar PDF" }).click(),
  ])
  expect(yearly.suggestedFilename()).toMatch(/^meu-saldo-relatorio-\d{4}\.pdf$/)
})

test("LGPD: download all my data, then delete the account (spec 7.12)", async ({ page }, info) => {
  const email = await signUpVerified(page, "lgpd")
  await addExpense(page)

  await page.goto("/configuracoes")
  await page.getByRole("link", { name: /Seus dados/ }).click()
  await expect(page).toHaveURL(/\/configuracoes\/dados$/)
  await shot(page, `${info.project.name}-data`)
  const [zip] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Baixar meus dados" }).click(),
  ])
  expect(zip.suggestedFilename()).toMatch(/^meu-saldo-meus-dados-\d{4}-\d{2}-\d{2}\.zip$/)
  const zipBytes = await readFile((await zip.path())!)
  expect(zipBytes.subarray(0, 2).toString()).toBe("PK")

  await page.getByRole("button", { name: "Excluir minha conta", exact: true }).click()
  const dialog = page.getByRole("dialog", { name: "Excluir sua conta?" })
  const submit = dialog.getByRole("button", { name: "Excluir minha conta para sempre" })
  await expect(submit).toBeDisabled()
  await dialog.getByLabel("Digite EXCLUIR para confirmar").fill("EXCLUIR")
  await dialog.getByLabel("Sua senha").fill("senha errada")
  await submit.click()
  await expect(dialog.getByText("Senha incorreta.")).toBeVisible()
  await shot(page, `${info.project.name}-delete`)
  await dialog.getByLabel("Sua senha").fill(PASSWORD)
  await submit.click()
  await expect(page).toHaveURL(/\/conta-excluida$/)
  await expect(page.getByRole("heading", { name: "Sua conta foi excluída" })).toBeVisible()
  await shot(page, `${info.project.name}-goodbye`)

  // The session is gone and the account no longer signs in.
  await page.goto("/inicio")
  await expect(page).toHaveURL(/\/entrar/)
  await page.getByLabel("E-mail").fill(email)
  await page.getByLabel("Senha", { exact: true }).fill(PASSWORD)
  await page.getByRole("button", { name: "Entrar", exact: true }).click()
  await expect(page.getByText(/E-mail ou senha incorretos/).filter({ visible: true })).toBeVisible()
})
