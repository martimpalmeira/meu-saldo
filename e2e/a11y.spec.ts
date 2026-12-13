import AxeBuilder from "@axe-core/playwright"
import type { Page } from "@playwright/test"
import { signUpVerified } from "./support/auth"
import { expect, test } from "./support/fixtures"

const PUBLIC_PAGES = [
  "/",
  "/entrar",
  "/cadastro",
  "/esqueci-senha",
  "/termos",
  "/privacidade",
  "/offline",
]
const APP_PAGES = [
  "/inicio",
  "/transacoes",
  "/contas",
  "/cartoes",
  "/categorias",
  "/orcamentos",
  "/metas",
  "/recorrentes",
  "/relatorios",
  "/notificacoes",
  "/mais",
  "/configuracoes",
  "/configuracoes/perfil",
  "/configuracoes/preferencias",
  "/configuracoes/seguranca",
  "/configuracoes/dados",
]

async function audit(page: Page, label: string) {
  await page.waitForLoadState("networkidle")
  await page.waitForTimeout(300) // charts and streamed sections settle
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
    .analyze()
  return violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => ({
      page: label,
      id: v.id,
      impact: v.impact,
      help: v.help,
      nodes: v.nodes
        .slice(0, 3)
        .map((n) => n.target.join(" ") + " :: " + n.failureSummary?.split("\n")[1]),
    }))
}

/** Spec 9: no console errors. Also catches CSP violations, which only show up as DevTools issues. */
async function watchConsole(page: Page) {
  const problems: string[] = []
  page.on("console", (m) => {
    if (m.type() === "error" || m.type() === "warning")
      problems.push(`${page.url()} ${m.type()}: ${m.text()}`)
  })
  page.on("pageerror", (e) => problems.push(`${page.url()} exception: ${e.message}`))
  const cdp = await page.context().newCDPSession(page)
  await cdp.send("Audits.enable")
  cdp.on("Audits.issueAdded", ({ issue }) => {
    if (issue.code === "ContentSecurityPolicyIssue")
      problems.push(`${page.url()} CSP: ${JSON.stringify(issue.details)}`)
  })
  return problems
}

for (const scheme of ["light", "dark"] as const) {
  test(`axe: no serious or critical issues, clean console (${scheme})`, async ({ page }, info) => {
    test.setTimeout(180_000)
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" })
    const consoleProblems = await watchConsole(page)
    const found = []
    for (const path of PUBLIC_PAGES) {
      await page.goto(path)
      found.push(...(await audit(page, `${info.project.name} ${scheme} ${path}`)))
    }
    await signUpVerified(page, `a11y-${scheme}`)
    for (const path of APP_PAGES) {
      await page.goto(path)
      found.push(...(await audit(page, `${info.project.name} ${scheme} ${path}`)))
    }
    if (found.length) console.warn(JSON.stringify(found, null, 1))
    expect(found).toEqual([])
    expect(consoleProblems).toEqual([])
  })
}
