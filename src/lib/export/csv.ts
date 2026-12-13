/**
 * CSV in the format Excel in Portuguese opens directly (spec 8.4): `;` as separator,
 * UTF-8 with BOM, CRLF line endings, numbers as "1.234,56" and dates as "31/12/2026".
 */

export const CSV_BOM = "﻿"

/** A cell: text is protected against formula injection; numbers are written as they are. */
export type CsvCell = string | { number: string } | null

/** Text cells that start like a formula would run in Excel; prefix them with a quote. */
const FORMULA_START = /^[=+\-@\t\r]/

function textCell(value: string) {
  const safe = FORMULA_START.test(value) ? `'${value}` : value
  return /[;"\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

export function csvCell(cell: CsvCell): string {
  if (cell === null) return ""
  if (typeof cell === "string") return textCell(cell)
  return cell.number
}

export function toCsv(header: string[], rows: CsvCell[][]): string {
  const lines = [header.map(textCell).join(";"), ...rows.map((r) => r.map(csvCell).join(";"))]
  return `${CSV_BOM}${lines.join("\r\n")}\r\n`
}

/** Cents as a Brazilian number Excel reads as a number: "-1.234,56" (ASCII minus). */
export function brNumber(cents: bigint | number): { number: string } {
  const value = BigInt(cents)
  const negative = value < 0n
  const abs = negative ? -value : value
  const reais = (abs / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".")
  const centavos = (abs % 100n).toString().padStart(2, "0")
  return { number: `${negative ? "-" : ""}${reais},${centavos}` }
}

/** "2026-12-31" → "31/12/2026". */
export function brDate(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split("-")
  return `${d}/${m}/${y}`
}
