import type { Page } from "@playwright/test"
import { addDays, todayInTimeZone } from "../src/lib/dates"
import { signUpVerified } from "./support/auth"
import { expect, test } from "./support/fixtures"

const nbsp = (s: string) => s.replace(/ /g, " ")

/** Screenshots for visual review: E2E_SHOTS=1 pnpm test:e2e e2e/recurrences.spec.ts */
async function shot(page: Page, name: string) {
  if (!process.env.E2E_SHOTS) return
  await page.screenshot({ path: `test-results/shots/${name}.png`, fullPage: true })
}

test("weekly expense with Repetir: past ones created, edit the next ones, pause and end", async ({
  page,
}, info) => {
  const tag = info.project.name
  const today = todayInTimeZone("America/Sao_Paulo")
  await signUpVerified(page, "recorrente")

  await page.goto("/contas")
  await page.getByRole("button", { name: "Nova conta" }).click()
  let dialog = page.getByRole("dialog")
  await dialog.getByLabel("Nome").fill("Banco")
  await dialog.getByLabel("Saldo atual").pressSequentially("100000")
  await dialog.getByRole("button", { name: "Criar conta" }).click()
  await expect(dialog).toBeHidden()

  await page.goto("/recorrentes")
  await expect(page.getByRole("heading", { name: "Nenhum lançamento recorrente" })).toBeVisible()
  await page.getByRole("button", { name: "Nova recorrência" }).click()
  dialog = page.getByRole("dialog", { name: "Novo lançamento" })
  await expect(dialog.getByLabel("Quanto você gastou?")).toBeFocused()
  await page.keyboard.type("5000")
  await dialog
    .locator("label")
    .filter({ hasText: /^Alimentação$/ })
    .click()
  await dialog.getByLabel(/Descrição/).fill("Feira")
  await dialog.getByLabel("Data").fill(addDays(today, -14))
  // Opened with "Todo mês"; switch to every week.
  await dialog.getByLabel("Repetir").click()
  await page.getByRole("option", { name: "Toda semana" }).click()
  await expect(dialog.getByText(/^Toda semana, (às|aos) /)).toBeVisible()
  await shot(page, `${tag}-recurrence-form`)
  await dialog.getByRole("button", { name: "Salvar", exact: true }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByText("Recorrência criada!").filter({ visible: true })).toBeVisible()

  // The rule, its monthly average (R$ 50 × 52 / 12) and the next 30 days.
  await expect(page.getByText("Feira").first()).toBeVisible()
  await expect(page.getByText(nbsp("R$ 216,67")).filter({ visible: true })).toBeVisible()
  const upcoming = page
    .getByText("Próximos 30 dias")
    .locator("xpath=ancestor::*[@data-slot='card'][1]")
  // Exact: "Terça-feira" also contains it on some days.
  await expect(upcoming.getByText("Feira", { exact: true })).toHaveCount(4)
  await shot(page, `${tag}-recurrences`)

  // Three occurrences already in the list (two weeks ago, last week, today).
  await page.goto("/transacoes?periodo=tudo")
  const rows = page.getByRole("button", { name: "Editar Feira" })
  await expect(rows).toHaveCount(3)

  // Edit the one from last week, "esta e as próximas".
  await rows.nth(1).click()
  dialog = page.getByRole("dialog", { name: "Editar lançamento" })
  await expect(dialog.getByText(/Lançamento recorrente: toda semana/)).toBeVisible()
  await dialog.getByLabel("Quanto você gastou?").fill("")
  await dialog.getByLabel("Quanto você gastou?").pressSequentially("6000")
  await dialog.getByRole("button", { name: "Salvar alterações" }).click()
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: /^Esta e as próximas/ })
    .click()
  await expect(page.getByText("Alterações salvas.").filter({ visible: true })).toBeVisible()
  await expect(rows.filter({ hasText: nbsp("R$ 60,00") })).toHaveCount(2)
  await expect(rows.filter({ hasText: nbsp("R$ 50,00") })).toHaveCount(1)

  // The rule took the new amount; pause and end it.
  await page.goto("/recorrentes")
  await expect(page.getByText(nbsp("R$ 260,00")).filter({ visible: true })).toBeVisible() // 60 × 52 / 12
  await page.getByRole("button", { name: "Ações de Feira" }).click()
  await page.getByRole("menuitem", { name: "Pausar" }).click()
  await expect(page.getByText("Pausada", { exact: true }).filter({ visible: true })).toBeVisible()
  await page.getByRole("button", { name: "Ações de Feira" }).click()
  await page.getByRole("menuitem", { name: "Encerrar" }).click()
  await page.getByRole("alertdialog").getByRole("button", { name: "Encerrar" }).click()
  await expect(page.getByText("Recorrência encerrada.").filter({ visible: true })).toBeVisible()
  await expect(page.getByText("Encerradas (1)").filter({ visible: true })).toBeVisible()
  await expect(page.getByRole("heading", { name: "Nenhum lançamento recorrente" })).toBeVisible()
})
