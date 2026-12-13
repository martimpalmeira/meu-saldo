/**
 * Money helpers. Amounts are ALWAYS integer cents (bigint in the database, number|bigint in JS).
 * Formatting happens only at display time; parsing is digit-based (currency mask), never float.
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

/** Largest amount accepted anywhere in the app: R$ 100 bilhões, in cents. */
export const MAX_CENTS = 10_000_000_000_000n

/**
 * Currency mask (spec 2): every typed digit shifts left, so "1234" means R$ 12,34.
 * Non-digits are ignored; the result is capped at MAX_CENTS.
 */
export function centsFromDigits(input: string): bigint {
  const digits = input
    .replace(/\D/g, "")
    .replace(/^0+(?=\d)/, "")
    .slice(0, 15)
  if (!digits) return 0n
  const value = BigInt(digits)
  return value > MAX_CENTS ? MAX_CENTS : value
}

/**
 * Applies an edit of the masked text to the amount, wherever the caret was (spec 2): digits
 * typed anywhere are appended on the right, deleting removes digits from the right, and
 * replacing the whole text (select all + type or paste) starts over.
 */
export function applyMaskedEdit(
  previousText: string,
  nextText: string,
  previousCents: bigint,
): bigint {
  let start = 0
  while (
    start < previousText.length &&
    start < nextText.length &&
    previousText[start] === nextText[start]
  ) {
    start += 1
  }
  let endPrev = previousText.length
  let endNext = nextText.length
  while (
    endPrev > start &&
    endNext > start &&
    previousText[endPrev - 1] === nextText[endNext - 1]
  ) {
    endPrev -= 1
    endNext -= 1
  }
  const removed = previousText.slice(start, endPrev).replace(/\D/g, "")
  const inserted = nextText.slice(start, endNext).replace(/\D/g, "")
  const previousDigits = previousText.replace(/\D/g, "")
  if (removed.length > 0 && removed.length === previousDigits.length)
    return centsFromDigits(inserted)
  const abs = previousCents < 0n ? -previousCents : previousCents
  const kept = abs.toString().slice(0, Math.max(0, abs.toString().length - removed.length))
  return centsFromDigits(kept + inserted)
}

/** Formats cents for an input field (no minus sign; the sign is chosen separately). */
export function formatCentsInput(cents: bigint): string {
  return formatCents(cents < 0n ? -cents : cents)
}

/**
 * Splits an amount by integer weights; leftover cents go to the FIRST part (same rule as
 * installments, spec 6.3). Example: 100 by [1,1,1] -> [34, 33, 33].
 */
export function splitByWeights(totalCents: bigint, weights: readonly number[]): bigint[] {
  if (weights.length === 0) return []
  if (weights.some((w) => !Number.isInteger(w) || w < 0)) {
    throw new RangeError("Weights must be non-negative integers")
  }
  const sum = BigInt(weights.reduce((a, b) => a + b, 0))
  if (sum === 0n) throw new RangeError("Weights must not all be zero")
  const parts = weights.map((w) => (totalCents * BigInt(w)) / sum)
  const remainder = totalCents - parts.reduce((a, b) => a + b, 0n)
  parts[0] = parts[0]! + remainder
  return parts
}

/** 50/30/20 rule (spec 7.2): essentials, lifestyle, savings. */
export function fiftyThirtyTwenty(incomeCents: bigint) {
  const [essentials, lifestyle, savings] = splitByWeights(incomeCents, [50, 30, 20])
  return { essentials: essentials!, lifestyle: lifestyle!, savings: savings! }
}

/**
 * Parses an amount typed the Brazilian way ("1.234,56", "R$ 12", "12,5") into cents.
 * Dots are thousands separators and the comma is the decimal separator. Returns null when the
 * text is not an amount. Never uses floating point.
 */
export function parseBRL(text: string): bigint | null {
  const cleaned = text.replace(/R\$/gi, "").replace(/[\s ]/g, "")
  const m = /^([-−])?(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/.exec(cleaned)
  if (!m) return null
  const reais = BigInt(m[2]!.replace(/\./g, ""))
  const centavos = BigInt((m[3] ?? "0").padEnd(2, "0"))
  const value = reais * 100n + centavos
  if (value > MAX_CENTS) return null
  return m[1] ? -value : value
}

/** Sums cents exactly. */
export function sumCents(values: Iterable<bigint>): bigint {
  let total = 0n
  for (const v of values) total += v
  return total
}

/**
 * Splits a purchase into equal installments; leftover cents go to the FIRST one (spec 6.3).
 * R$ 100,00 in 3x -> 33,34 + 33,33 + 33,33.
 */
export function splitInstallments(totalCents: bigint, count: number): bigint[] {
  if (!Number.isInteger(count) || count < 1 || count > 120) {
    throw new RangeError("Installments must be an integer between 1 and 120")
  }
  if (totalCents < BigInt(count)) throw new RangeError("Each installment needs at least 1 cent")
  return splitByWeights(
    totalCents,
    Array.from({ length: count }, () => 1),
  )
}

/** Signed value of a money movement: "in" adds, "out" subtracts. */
export function signedCents(direction: "in" | "out", amountCents: bigint): bigint {
  return direction === "in" ? amountCents : -amountCents
}
