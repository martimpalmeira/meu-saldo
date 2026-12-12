/**
 * Money helpers. Amounts are ALWAYS integer cents (bigint in the database, number|bigint in JS).
 * Formatting happens only at display time. Parsing, sums and installment splits arrive in Fase 3.
 */

const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" })

/** Formats integer cents as Brazilian Real, e.g. 123456 -> "R$ 1.234,56". */
export function formatCents(cents: number | bigint): string {
  if (typeof cents === "number" && !Number.isSafeInteger(cents)) {
    throw new RangeError("Amount must be an integer number of cents")
  }
  const value = typeof cents === "bigint" ? cents : BigInt(cents)
  const negative = value < 0n
  const abs = negative ? -value : value
  const reais = abs / 100n
  const centavos = abs % 100n
  // Intl handles grouping/symbol; integer reais avoid float rounding on large values.
  const formatted = BRL.format(Number(reais)).replace(
    /,00$/,
    `,${centavos.toString().padStart(2, "0")}`,
  )
  return negative ? `\u2212${formatted}` : formatted
}
