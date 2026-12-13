import {
  addMonths,
  isIsoDate,
  isIsoMonth,
  type IsoDate,
  type IsoMonth,
  monthBounds,
  monthOf,
} from "./dates"
import { MAX_CENTS } from "./money"

/*
 * Transaction filters live in the URL (spec 7.4: shareable, survive reloads). Parameter names
 * are in Portuguese because users see them. Invalid values are ignored, never trusted: the
 * server parses the same parameters again before querying.
 */

export type TransactionTypeFilter = "expense" | "income" | "transfer"
export type StatusFilter = "paid" | "pending"

export type Period =
  | { kind: "month"; month: IsoMonth }
  | { kind: "range"; from: IsoDate | null; to: IsoDate | null }
  | { kind: "all" }

export type TransactionFilters = {
  period: Period
  type: TransactionTypeFilter | null
  accountIds: string[]
  cardIds: string[]
  categoryIds: string[]
  status: StatusFilter | null
  minCents: bigint | null
  maxCents: bigint | null
  search: string
  tag: string | null
}

export type SearchParamsRecord = Record<string, string | string[] | undefined>

const TYPE_PARAM: Record<string, TransactionTypeFilter> = {
  despesa: "expense",
  receita: "income",
  transferencia: "transfer",
}
const TYPE_TO_PARAM: Record<TransactionTypeFilter, string> = {
  expense: "despesa",
  income: "receita",
  transfer: "transferencia",
}
const STATUS_PARAM: Record<string, StatusFilter> = { pago: "paid", pendente: "pending" }
const STATUS_TO_PARAM: Record<StatusFilter, string> = { paid: "pago", pending: "pendente" }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value
}

function all(value: string | string[] | undefined): string[] {
  if (value === undefined) return []
  return Array.isArray(value) ? value : [value]
}

function cents(value: string | undefined): bigint | null {
  if (!value || !/^\d{1,15}$/.test(value)) return null
  const v = BigInt(value)
  return v > MAX_CENTS ? null : v
}

function uuids(value: string | string[] | undefined): string[] {
  return [...new Set(all(value).filter((v) => UUID.test(v)))].slice(0, 50)
}

/** Parses the page's search params. `today` decides the default month. */
export function parseTransactionFilters(
  params: SearchParamsRecord,
  today: IsoDate,
): TransactionFilters {
  const month = first(params.mes)
  const from = first(params.de)
  const to = first(params.ate)
  let period: Period
  if (first(params.periodo) === "tudo") {
    period = { kind: "all" }
  } else if ((from && isIsoDate(from)) || (to && isIsoDate(to))) {
    let rangeFrom = from && isIsoDate(from) ? from : null
    let rangeTo = to && isIsoDate(to) ? to : null
    if (rangeFrom && rangeTo && rangeFrom > rangeTo) [rangeFrom, rangeTo] = [rangeTo, rangeFrom]
    period = { kind: "range", from: rangeFrom, to: rangeTo }
  } else if (month && isIsoMonth(month)) {
    period = { kind: "month", month }
  } else {
    period = { kind: "month", month: monthOf(today) }
  }

  let minCents = cents(first(params.min))
  let maxCents = cents(first(params.max))
  if (minCents !== null && maxCents !== null && minCents > maxCents) {
    ;[minCents, maxCents] = [maxCents, minCents]
  }

  const search = (first(params.busca) ?? "").trim().slice(0, 80)
  const tag = (first(params.etiqueta) ?? "").trim().replace(/^#+/, "").slice(0, 30)

  return {
    period,
    type: TYPE_PARAM[first(params.tipo) ?? ""] ?? null,
    accountIds: uuids(params.conta),
    cardIds: uuids(params.cartao),
    categoryIds: uuids(params.categoria),
    status: STATUS_PARAM[first(params.status) ?? ""] ?? null,
    minCents,
    maxCents,
    search,
    tag: tag || null,
  }
}

/** Builds the query string for a set of filters (the default month is left out). */
export function serializeTransactionFilters(filters: TransactionFilters, today: IsoDate): string {
  const params = new URLSearchParams()
  const { period } = filters
  if (period.kind === "all") params.set("periodo", "tudo")
  else if (period.kind === "range") {
    if (period.from) params.set("de", period.from)
    if (period.to) params.set("ate", period.to)
  } else if (period.month !== monthOf(today)) params.set("mes", period.month)
  if (filters.type) params.set("tipo", TYPE_TO_PARAM[filters.type])
  for (const id of filters.accountIds) params.append("conta", id)
  for (const id of filters.cardIds) params.append("cartao", id)
  for (const id of filters.categoryIds) params.append("categoria", id)
  if (filters.status) params.set("status", STATUS_TO_PARAM[filters.status])
  if (filters.minCents !== null) params.set("min", filters.minCents.toString())
  if (filters.maxCents !== null) params.set("max", filters.maxCents.toString())
  if (filters.search) params.set("busca", filters.search)
  if (filters.tag) params.set("etiqueta", filters.tag)
  return params.toString()
}

/** Date range of a period; null bounds mean "open". */
export function periodRange(period: Period): { from: IsoDate | null; to: IsoDate | null } {
  if (period.kind === "all") return { from: null, to: null }
  if (period.kind === "range") return { from: period.from, to: period.to }
  const { start, end } = monthBounds(period.month)
  return { from: start, to: end }
}

export function shiftMonth(period: Period, delta: number, today: IsoDate): Period {
  const base = period.kind === "month" ? period.month : monthOf(today)
  return { kind: "month", month: addMonths(base, delta) }
}

/** Number of filters besides the period (for the "Filtros (3)" badge). */
export function countActiveFilters(filters: TransactionFilters): number {
  return (
    (filters.type ? 1 : 0) +
    (filters.accountIds.length > 0 ? 1 : 0) +
    (filters.cardIds.length > 0 ? 1 : 0) +
    (filters.categoryIds.length > 0 ? 1 : 0) +
    (filters.status ? 1 : 0) +
    (filters.minCents !== null || filters.maxCents !== null ? 1 : 0) +
    (filters.tag ? 1 : 0)
  )
}

export const EMPTY_FILTERS = (today: IsoDate): TransactionFilters => ({
  period: { kind: "month", month: monthOf(today) },
  type: null,
  accountIds: [],
  cardIds: [],
  categoryIds: [],
  status: null,
  minCents: null,
  maxCents: null,
  search: "",
  tag: null,
})
