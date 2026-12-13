import { mkdirSync, writeFileSync } from "node:fs"
import { and, eq, isNull } from "drizzle-orm"
import { strFromU8, unzipSync } from "fflate"
import { beforeAll, describe, expect, it } from "vitest"
import { addMonths, monthOf, todayInTimeZone } from "@/lib/dates"
import { CSV_BOM } from "@/lib/export/csv"
import { periodBounds, type ReportPeriod } from "@/lib/report-period"
import { db } from "@/server/db"
import { account, session, transaction } from "@/server/db/schema"
import { buildTransactionsCsv, TRANSACTION_CSV_HEADER } from "@/server/export/transactions-csv"
import { buildUserDataZip } from "@/server/export/user-data"
import { renderReportPdf } from "@/server/reports/pdf/render"
import { getReport } from "@/server/reports/report"
import { seedDemoUser } from "@/server/services/demo-user"
import { createVerifiedUser, signIn } from "./helpers"

/* Acceptance (Fase 8): the CSV and the PDF of the demo user's report. */

const today = todayInTimeZone("America/Sao_Paulo")
const month: ReportPeriod = { kind: "month", month: addMonths(monthOf(today), -1) }
let userId = ""
const demoEmail = `demo.export.${Date.now()}@exemplo.com.br`

beforeAll(async () => {
  const seeded = await seedDemoUser({
    today,
    email: demoEmail,
    password: "senha do demo de teste",
  })
  userId = seeded.userId
}, 120_000)

/** Minimal parser for our own CSV: `;`, quotes doubled, CRLF. */
function parseCsv(text: string) {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ""
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"'
        i++
      } else if (ch === '"') quoted = false
      else cell += ch
    } else if (ch === '"') quoted = true
    else if (ch === ";") {
      row.push(cell)
      cell = ""
    } else if (ch === "\r" && text[i + 1] === "\n") {
      row.push(cell)
      rows.push(row)
      row = []
      cell = ""
      i++
    } else cell += ch
  }
  return rows
}

/** "-1.234,56" → -123456n */
const centsOf = (value: string) => BigInt(value.replace(/\./g, "").replace(",", ""))

describe("transactions CSV (spec 8.4)", () => {
  it("opens in Excel pt-BR: BOM, `;`, CRLF, Brazilian numbers and dates; totals match the report", async () => {
    const csv = await buildTransactionsCsv(userId, periodBounds(month))
    expect(csv.startsWith(CSV_BOM)).toBe(true)
    const [header, ...lines] = parseCsv(csv.slice(1))
    expect(header).toEqual(TRANSACTION_CSV_HEADER)
    expect(lines.length).toBeGreaterThan(20)
    const col = (name: string) => TRANSACTION_CSV_HEADER.indexOf(name)
    for (const line of lines) {
      expect(line).toHaveLength(TRANSACTION_CSV_HEADER.length)
      expect(line[col("Data")]).toMatch(/^\d{2}\/\d{2}\/\d{4}$/)
      expect(line[col("Valor (R$)")]).toMatch(/^-?\d{1,3}(\.\d{3})*,\d{2}$/)
    }
    const report = await getReport(userId, month, today)
    const total = (type: string) =>
      lines
        .filter((l) => l[col("Tipo")] === type)
        .reduce((a, l) => a + centsOf(l[col("Valor (R$)")]!), 0n)
    expect(total("Despesa")).toBe(-report.summary.expense)
    expect(total("Receita")).toBe(report.summary.income)
    // Card purchases carry the invoice due date as "Data no relatório".
    expect(lines.some((l) => l[col("Data")] !== l[col("Data no relatório")])).toBe(true)
    expect(lines.some((l) => /^\d+\/\d+$/.test(l[col("Parcela")]!))).toBe(true)
  })

  it("another user's export has only the header (isolation)", async () => {
    const other = await createVerifiedUser()
    const csv = await buildTransactionsCsv(other.session.user.id, periodBounds(month))
    expect(parseCsv(csv.slice(1))).toHaveLength(1)
  })
})

describe("report PDF (spec 8.4)", () => {
  it("renders a valid multi-page A4 PDF for the demo user", async () => {
    const report = await getReport(userId, month, today)
    const pdf = await renderReportPdf(report, {
      userName: "Ana Souza",
      generatedAt: "13/12/2026 às 21:30",
    })
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-")
    const pages = pdf.toString("latin1").match(/\/Type \/Page\b/g) ?? []
    expect(pages.length).toBeGreaterThanOrEqual(3)
    mkdirSync("test-results", { recursive: true })
    writeFileSync("test-results/relatorio-demo.pdf", pdf)
  }, 60_000)

  it("renders an empty period too", async () => {
    const report = await getReport(userId, { kind: "year", year: 2001 }, today)
    expect(report.hasData).toBe(false)
    const pdf = await renderReportPdf(report, { userName: "Ana", generatedAt: "agora" })
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-")
  }, 60_000)
})

describe("LGPD export (spec 7.12)", () => {
  it("has README, full JSON and CSVs with every transaction, and no secrets", async () => {
    // A live session, so its token exists in the database and must not leak.
    const signedIn = await signIn(demoEmail, "senha do demo de teste")
    expect(signedIn.res.status).toBe(200)
    const zip = await buildUserDataZip(userId, today)
    const files = unzipSync(zip)
    expect(Object.keys(files).sort()).toEqual(
      [
        "LEIA-ME.txt",
        "cartoes.csv",
        "categorias.csv",
        "contas.csv",
        "meus-dados.json",
        "metas-movimentos.csv",
        "metas.csv",
        "orcamentos.csv",
        "recorrencias.csv",
        "transacoes.csv",
      ].sort(),
    )
    const json = strFromU8(files["meus-dados.json"]!)
    const data = JSON.parse(json) as {
      profile: { email: string }
      transactions: { id: string; amountCents: number }[]
      accounts: unknown[]
      creditCards: unknown[]
      goals: unknown[]
      securityEvents: { event: string }[]
    }
    expect(data.profile.email).toBe(demoEmail)
    const live = await db
      .select({ id: transaction.id, amountCents: transaction.amountCents })
      .from(transaction)
      .where(and(eq(transaction.userId, userId), isNull(transaction.deletedAt)))
    expect(data.transactions).toHaveLength(live.length)
    expect(data.transactions.reduce((a, t) => a + t.amountCents, 0)).toBe(
      Number(live.reduce((a, t) => a + t.amountCents, 0n)),
    )
    expect(data.accounts).toHaveLength(3)
    expect(data.creditCards).toHaveLength(2)
    expect(data.goals).toHaveLength(3)
    expect(data.securityEvents.some((e) => e.event === "login")).toBe(true)

    // Never: password hash, session tokens.
    const [credential] = await db
      .select({ password: account.password })
      .from(account)
      .where(eq(account.userId, userId))
    const tokens = await db
      .select({ token: session.token })
      .from(session)
      .where(eq(session.userId, userId))
    expect(tokens.length).toBeGreaterThan(0)
    const everything = Object.values(files)
      .map((f) => strFromU8(f))
      .join("\n")
    expect(everything).not.toContain(credential!.password!)
    for (const { token } of tokens) expect(everything).not.toContain(token)
    expect(json).not.toMatch(/"password"|"token"|"secret"|"backupCodes"/)

    // Every live transaction once in the CSV (a transfer is one line with its destination).
    // strFromU8 (TextDecoder) already drops the BOM.
    const csvLines = parseCsv(strFromU8(files["transacoes.csv"]!))
    const transfers = live.length - csvLines.length + 1
    expect(transfers).toBeGreaterThan(0)
    for (const name of ["transacoes.csv", "contas.csv", "metas.csv"]) {
      expect([...files[name]!.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]) // UTF-8 BOM
    }
  }, 60_000)

  it("another user's export has only their own data (isolation)", async () => {
    const other = await createVerifiedUser()
    const files = unzipSync(await buildUserDataZip(other.session.user.id, today))
    const data = JSON.parse(strFromU8(files["meus-dados.json"]!)) as {
      profile: { email: string }
      transactions: unknown[]
      accounts: unknown[]
    }
    expect(data.profile.email).toBe(other.email)
    expect(data.transactions).toHaveLength(0)
    expect(data.accounts).toHaveLength(0)
    expect(strFromU8(files["meus-dados.json"]!)).not.toContain(userId)
  })
})
