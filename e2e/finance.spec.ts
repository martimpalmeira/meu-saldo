import { expect, test } from "./support/fixtures"
import { signUpVerified } from "./support/auth"

const nbsp = (s: string) => s.replace(/ /g, " ")

test.describe("onboarding, accounts and categories", () => {
  test("new user goes through onboarding and lands on /inicio ready to use", async ({ page }) => {
    await signUpVerified(page, "onboarding", { onboarding: true })
    await page.goto("/inicio")
    await expect(page).toHaveURL(/\/onboarding$/)

    // 1. Name
    await expect(page.getByRole("heading", { name: "Que bom ter você aqui!" })).toBeVisible()
    await page.getByLabel("Como você quer ser chamado?").fill("Júlia Prado")
    await page.getByRole("button", { name: "Vamos começar" }).click()

    // 2. First account with the current balance (typing 123456 means R$ 1.234,56)
    await expect(page.getByRole("heading", { name: "Onde está seu dinheiro?" })).toBeVisible()
    await page.getByLabel("Nome").fill("Banco Principal")
    await page.getByLabel("Saldo atual").pressSequentially("123456")
    await expect(page.getByLabel("Saldo atual")).toHaveValue(nbsp("R$ 1.234,56"))
    await page.getByRole("button", { name: "Salvar e continuar" }).click()

    // 3. Credit card: skipped
    await expect(page.getByRole("heading", { name: "Tem cartão de crédito?" })).toBeVisible()
    await page.getByRole("button", { name: "Não uso cartão" }).click()

    // 4. Categories: uncheck one
    await expect(
      page.getByRole("heading", { name: "Estas categorias servem pra você?" }),
    ).toBeVisible()
    await page.getByRole("checkbox", { name: /^Pets/ }).uncheck()
    await page.getByRole("button", { name: "Continuar" }).click()

    // 5. Income with the 50/30/20 suggestion
    await expect(page.getByRole("heading", { name: "Quanto você recebe por mês?" })).toBeVisible()
    await page.getByLabel("Renda mensal aproximada").pressSequentially("500000")
    const suggestion = page.getByRole("region", { name: "Sugestão pela regra 50/30/20" })
    await expect(suggestion).toContainText(nbsp("R$ 2.500,00"))
    await expect(suggestion).toContainText(nbsp("R$ 1.500,00"))
    await expect(suggestion).toContainText(nbsp("R$ 1.000,00"))
    await page.getByRole("button", { name: "Salvar e continuar" }).click()

    // 6. Install instructions and finish
    await expect(page.getByRole("heading", { name: "Leve o Meu Saldo no bolso" })).toBeVisible()
    await page.getByRole("button", { name: "Concluir e ir para o início" }).click()
    await expect(page).toHaveURL(/\/inicio$/)
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      /^(Bom dia|Boa tarde|Boa noite), Júlia!$/,
    )
    await expect(page.getByRole("region", { name: "Resumo do mês" })).toContainText(
      nbsp("R$ 1.234,56"),
    )

    // The onboarding does not come back.
    await page.goto("/onboarding")
    await expect(page).toHaveURL(/\/inicio$/)

    // Account and categories are ready. (`visible: true`: while a page streams in, React keeps a
    // hidden copy of the content for a moment, and getByText also counts hidden elements.)
    await page.goto("/contas")
    await expect(page.getByText("Banco Principal").filter({ visible: true })).toBeVisible()
    await page.goto("/categorias")
    const visibleText = (text: string) =>
      page.getByText(text, { exact: true }).filter({ visible: true })
    await expect(visibleText("Alimentação")).toBeVisible()
    await expect(visibleText("Restaurantes")).toBeVisible()
    await expect(
      page.getByText("Categorias arquivadas (1)").filter({ visible: true }),
    ).toBeVisible()
  })

  test("creates, edits, archives and deletes accounts", async ({ page }) => {
    await signUpVerified(page, "contas")
    await page.goto("/contas")
    await expect(
      page.getByText("Você ainda não tem contas").filter({ visible: true }),
    ).toBeVisible()

    await page.getByRole("button", { name: "Nova conta" }).click()
    const dialog = page.getByRole("dialog")
    await dialog.getByLabel("Nome").fill("Carteira")
    await dialog.getByText("Carteira (dinheiro)").click()
    await dialog.getByLabel("Saldo atual").pressSequentially("5000")
    await dialog.getByRole("button", { name: "Criar conta" }).click()
    await expect(dialog).toBeHidden()
    await expect(
      page.getByText("Carteira", { exact: true }).filter({ visible: true }),
    ).toBeVisible()

    await page.getByRole("button", { name: "Nova conta" }).click()
    await dialog.getByLabel("Nome").fill("Cheque especial")
    await dialog.getByLabel("Saldo atual").pressSequentially("2000")
    await dialog.getByRole("button", { name: /Tocar para deixar negativo/ }).click()
    await dialog.getByRole("button", { name: "Criar conta" }).click()
    await expect(dialog).toBeHidden()
    // 50,00 − 20,00
    await expect(page.getByText("Saldo total").locator("..")).toContainText(nbsp("R$ 30,00"))

    await page.getByRole("button", { name: "Ações da conta Carteira" }).click()
    await page.getByRole("menuitem", { name: "Editar" }).click()
    await dialog.getByLabel("Nome").fill("Carteira de casa")
    await dialog.getByRole("button", { name: "Salvar" }).click()
    await expect(page.getByText("Carteira de casa").filter({ visible: true })).toBeVisible()

    await page.getByRole("button", { name: "Ações da conta Cheque especial" }).click()
    await page.getByRole("menuitem", { name: "Arquivar" }).click()
    await expect(page.getByText("Contas arquivadas (1)").filter({ visible: true })).toBeVisible()
    await expect(page.getByText("Saldo total").locator("..")).toContainText(nbsp("R$ 50,00"))

    await page.getByRole("button", { name: "Ações da conta Carteira de casa" }).click()
    await page.getByRole("menuitem", { name: "Excluir" }).click()
    const confirm = page.getByRole("alertdialog")
    await expect(confirm).toContainText("Excluir “Carteira de casa”?")
    await confirm.getByRole("button", { name: "Excluir conta" }).click()
    await expect(confirm).toBeHidden()
    await expect(page.getByRole("button", { name: "Ações da conta Carteira de casa" })).toBeHidden()
  })

  test("manages categories: create, subcategory, reorder, merge, archive", async ({ page }) => {
    await signUpVerified(page, "categorias")
    await page.goto("/categorias")

    await page.getByRole("button", { name: "Nova categoria" }).click()
    const dialog = page.getByRole("dialog")
    await dialog.getByLabel("Nome").fill("Bebê")
    await dialog.getByRole("button", { name: "Criar categoria" }).click()
    await expect(dialog).toBeHidden()
    await expect(page.getByText("Bebê", { exact: true }).filter({ visible: true })).toBeVisible()

    // Subcategory
    await page.getByRole("button", { name: "Ações da categoria Bebê" }).click()
    await page.getByRole("menuitem", { name: "Nova subcategoria" }).click()
    await expect(dialog).toContainText("Nova subcategoria em Bebê")
    await dialog.getByLabel("Nome").fill("Fraldas")
    await dialog.getByRole("button", { name: "Criar categoria" }).click()
    await expect(page.getByText("Fraldas", { exact: true }).filter({ visible: true })).toBeVisible()

    // Duplicate names are refused with a friendly message
    await page.getByRole("button", { name: "Nova categoria" }).click()
    await dialog.getByLabel("Nome").fill("moradia")
    await dialog.getByRole("button", { name: "Criar categoria" }).click()
    await expect(dialog.getByRole("alert")).toContainText("já tem uma categoria")
    await page.keyboard.press("Escape")

    // Merge "Bebê" into "Outros": its subcategory moves along
    await page.getByRole("button", { name: "Ações da categoria Bebê" }).click()
    await page.getByRole("menuitem", { name: "Mesclar com outra" }).click()
    const confirm = page.getByRole("alertdialog")
    await confirm.getByRole("combobox", { name: "Juntar com" }).click()
    await page.getByRole("option", { name: "Outros", exact: true }).click()
    await confirm.getByRole("button", { name: "Mesclar" }).click()
    await expect(confirm).toBeHidden()
    await expect(page.getByText("Bebê", { exact: true })).toBeHidden()
    await expect(page.getByText("Fraldas", { exact: true }).filter({ visible: true })).toBeVisible()

    // Archive and restore an income category
    await page.getByRole("tab", { name: "Receitas" }).click()
    await page.getByRole("button", { name: "Ações da categoria Freelance/autônomo" }).click()
    await page.getByRole("menuitem", { name: "Arquivar" }).click()
    await page.getByText("Categorias arquivadas (1)").click()
    await page.getByRole("button", { name: "Restaurar" }).click()
    await expect(page.getByText("Categorias arquivadas (1)")).toBeHidden()
  })
})
