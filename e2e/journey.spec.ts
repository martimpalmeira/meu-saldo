import { PASSWORD, uniqueEmail, waitForMail } from "./support/auth"
import { expect, test } from "./support/fixtures"

const nbsp = (s: string) => s.replace(/ /g, " ")

/**
 * Spec 10, required E2E: sign-up → onboarding → record an expense → see it on the dashboard,
 * in one go, through the real screens only (landing, e-mail link, guided setup, quick add).
 */
test("first day: from the landing page to the first expense on the dashboard", async ({ page }) => {
  test.setTimeout(90_000)
  const email = uniqueEmail("jornada")

  await page.goto("/")
  await page.getByRole("main").getByRole("link", { name: "Criar conta grátis" }).first().click()
  await page.getByLabel("Como podemos te chamar?").fill("Rafa Lima")
  await page.getByLabel("E-mail").fill(email)
  await page.getByLabel("Crie uma senha").fill(PASSWORD)
  await page.getByRole("button", { name: "Criar conta grátis" }).click()
  await expect(page).toHaveURL(/\/verificar-email$/)

  const mail = await waitForMail(email, "verifyEmail")
  await page.goto(mail.action!.url)
  await page.getByRole("link", { name: "Começar" }).click()

  // Guided setup: name, account with balance, no card, default categories, income, finish.
  // Each step waits for its heading, so a click never lands on the step that is leaving.
  const step = (name: string) => expect(page.getByRole("heading", { name })).toBeVisible()
  await expect(page).toHaveURL(/\/onboarding$/)
  await step("Que bom ter você aqui!")
  await page.getByLabel("Como você quer ser chamado?").fill("Rafa")
  await page.getByRole("button", { name: "Vamos começar" }).click()
  await step("Onde está seu dinheiro?")
  await page.getByLabel("Nome").fill("Conta Corrente")
  await page.getByLabel("Saldo atual").pressSequentially("250000")
  await page.getByRole("button", { name: "Salvar e continuar" }).click()
  await step("Tem cartão de crédito?")
  await page.getByRole("button", { name: "Não uso cartão" }).click()
  await step("Estas categorias servem pra você?")
  await page.getByRole("button", { name: "Continuar" }).click()
  await step("Quanto você recebe por mês?")
  await page.getByLabel("Renda mensal aproximada").pressSequentially("400000")
  await page.getByRole("button", { name: "Salvar e continuar" }).click()
  await step("Leve o Meu Saldo no bolso")
  await page.getByRole("button", { name: "Concluir e ir para o início" }).click()
  await expect(page).toHaveURL(/\/inicio$/)
  const summary = page.getByRole("region", { name: "Resumo do mês" })
  await expect(summary).toContainText(nbsp("R$ 2.500,00"))

  // First expense from the "+" button: amount, category, save.
  await page.getByRole("button", { name: "Novo lançamento" }).first().click()
  const dialog = page.getByRole("dialog", { name: "Novo lançamento" })
  await expect(dialog.getByLabel("Quanto você gastou?")).toBeFocused()
  await page.keyboard.type("4590")
  await dialog
    .locator("label")
    .filter({ hasText: /^Alimentação$/ })
    .click()
  await dialog.getByRole("button", { name: "Salvar", exact: true }).click()
  await expect(page.getByText("Despesa registrada!").filter({ visible: true })).toBeVisible()

  // Dashboard updated at once: balance, month expenses, latest transactions, by category.
  await expect(summary).toContainText(nbsp("R$ 2.454,10"))
  await expect(summary).toContainText(nbsp("R$ 45,90"))
  await expect(
    page.getByRole("region", { name: "Últimas transações" }).getByRole("button", {
      name: "Editar Alimentação",
    }),
  ).toContainText(nbsp("R$ 45,90"))
  await expect(page.getByRole("region", { name: "Despesas por categoria" })).toContainText(
    "Alimentação",
  )
})
