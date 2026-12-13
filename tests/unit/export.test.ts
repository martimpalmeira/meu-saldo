import { describe, expect, it } from "vitest"
import { brDate, brNumber, CSV_BOM, csvCell, toCsv } from "@/lib/export/csv"
import {
  attachment,
  periodFileStem,
  reportPdfName,
  transactionsCsvName,
  userDataZipName,
} from "@/lib/export/file-names"
import { percentChange } from "@/lib/percent"

describe("CSV for Excel in Portuguese (spec 8.4)", () => {
  it("writes BOM, `;` and CRLF", () => {
    const csv = toCsv(["Data", "Valor (R$)"], [["01/12/2026", brNumber(-12345n)]])
    expect(csv).toBe(`${CSV_BOM}Data;Valor (R$)\r\n01/12/2026;-123,45\r\n`)
  })

  it("formats money the Brazilian way, with an ASCII minus Excel reads as a number", () => {
    expect(brNumber(0n).number).toBe("0,00")
    expect(brNumber(5n).number).toBe("0,05")
    expect(brNumber(-5n).number).toBe("-0,05")
    expect(brNumber(123456n).number).toBe("1.234,56")
    expect(brNumber(-100000000n).number).toBe("-1.000.000,00")
    expect(brNumber(99).number).toBe("0,99")
  })

  it("formats dates as dd/mm/aaaa", () => {
    expect(brDate("2026-02-28")).toBe("28/02/2026")
    expect(brDate("2026-12-13T21:30:00.000Z")).toBe("13/12/2026")
  })

  it("quotes separators, quotes and line breaks", () => {
    expect(csvCell("Pão; leite")).toBe('"Pão; leite"')
    expect(csvCell('Disse "oi"')).toBe('"Disse ""oi"""')
    expect(csvCell("linha 1\nlinha 2")).toBe('"linha 1\nlinha 2"')
    expect(csvCell(null)).toBe("")
  })

  it("never lets a description run as a formula, but keeps numbers as numbers", () => {
    expect(csvCell('=HYPERLINK("x")')).toBe('"\'=HYPERLINK(""x"")"')
    expect(csvCell("+55 11")).toBe("'+55 11")
    expect(csvCell("-desconto")).toBe("'-desconto")
    expect(csvCell("@soma")).toBe("'@soma")
    expect(csvCell(brNumber(-100n))).toBe("-1,00")
  })
})

describe("export file names", () => {
  it("follows meu-saldo-relatorio-2026-12.pdf for every kind of period", () => {
    expect(reportPdfName({ kind: "month", month: "2026-12" })).toBe(
      "meu-saldo-relatorio-2026-12.pdf",
    )
    expect(periodFileStem({ kind: "quarter", year: 2026, quarter: 4 })).toBe("2026-T4")
    expect(periodFileStem({ kind: "year", year: 2026 })).toBe("2026")
    expect(transactionsCsvName({ kind: "custom", from: "2026-03-05", to: "2026-04-20" })).toBe(
      "meu-saldo-transacoes-2026-03-05-a-2026-04-20.csv",
    )
    expect(userDataZipName("2026-12-13")).toBe("meu-saldo-meus-dados-2026-12-13.zip")
    expect(attachment("a.pdf")).toBe('attachment; filename="a.pdf"')
  })
})

describe("percentChange", () => {
  it("has one decimal, a sign, and null without a base", () => {
    expect(percentChange(150n, 100n)).toBe(50)
    expect(percentChange(50n, 100n)).toBe(-50)
    expect(percentChange(1n, 3n)).toBe(-66.6)
    expect(percentChange(10n, 0n)).toBeNull()
    expect(percentChange(-50n, -100n)).toBe(50)
  })
})
