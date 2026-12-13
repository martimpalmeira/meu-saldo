import { describe, expect, it } from "vitest"
import {
  countActiveFilters,
  EMPTY_FILTERS,
  parseTransactionFilters,
  periodRange,
  serializeTransactionFilters,
  shiftMonth,
} from "@/lib/transaction-filters"

const today = "2026-12-12"
const A = "01970000-0000-7000-8000-00000000000a"
const B = "01970000-0000-7000-8000-00000000000b"

describe("transaction filters in the URL", () => {
  it("defaults to the current month", () => {
    const f = parseTransactionFilters({}, today)
    expect(f).toEqual(EMPTY_FILTERS(today))
    expect(periodRange(f.period)).toEqual({ from: "2026-12-01", to: "2026-12-31" })
    expect(serializeTransactionFilters(f, today)).toBe("")
  })

  it("reads every parameter", () => {
    const f = parseTransactionFilters(
      {
        mes: "2026-02",
        tipo: "despesa",
        conta: [A, B, A],
        categoria: B,
        status: "pendente",
        min: "1000",
        max: "500",
        busca: "  mercado ",
        etiqueta: "#viagem",
      },
      today,
    )
    expect(f.period).toEqual({ kind: "month", month: "2026-02" })
    expect(periodRange(f.period).to).toBe("2026-02-28")
    expect(f.type).toBe("expense")
    expect(f.accountIds).toEqual([A, B])
    expect(f.categoryIds).toEqual([B])
    expect(f.status).toBe("pending")
    expect([f.minCents, f.maxCents]).toEqual([500n, 1000n])
    expect(f.search).toBe("mercado")
    expect(f.tag).toBe("viagem")
    expect(countActiveFilters(f)).toBe(6)
  })

  it("ignores invalid or hostile values", () => {
    const f = parseTransactionFilters(
      {
        mes: "2026-13",
        tipo: "roubo",
        conta: ["1 OR 1=1", "../etc"],
        status: "x",
        min: "-5",
        max: "1e9",
        busca: "x".repeat(500),
      },
      today,
    )
    expect(f.period).toEqual({ kind: "month", month: "2026-12" })
    expect(f.type).toBeNull()
    expect(f.accountIds).toEqual([])
    expect(f.status).toBeNull()
    expect(f.minCents).toBeNull()
    expect(f.maxCents).toBeNull()
    expect(f.search).toHaveLength(80)
  })

  it("supports custom ranges and all time", () => {
    expect(parseTransactionFilters({ de: "2026-05-10", ate: "2026-01-01" }, today).period).toEqual({
      kind: "range",
      from: "2026-01-01",
      to: "2026-05-10",
    })
    expect(parseTransactionFilters({ de: "2026-05-10" }, today).period).toEqual({
      kind: "range",
      from: "2026-05-10",
      to: null,
    })
    const all = parseTransactionFilters({ periodo: "tudo", mes: "2026-01" }, today)
    expect(all.period).toEqual({ kind: "all" })
    expect(periodRange(all.period)).toEqual({ from: null, to: null })
  })

  it("round-trips through the query string", () => {
    const f = parseTransactionFilters(
      { mes: "2026-11", tipo: "receita", conta: A, busca: "salário", min: "100" },
      today,
    )
    const qs = serializeTransactionFilters(f, today)
    const back = parseTransactionFilters(Object.fromEntries(new URLSearchParams(qs)), today)
    expect(back).toEqual(f)
  })

  it("moves between months", () => {
    expect(shiftMonth({ kind: "month", month: "2026-01" }, -1, today)).toEqual({
      kind: "month",
      month: "2025-12",
    })
    expect(shiftMonth({ kind: "all" }, 1, today)).toEqual({ kind: "month", month: "2027-01" })
  })
})
