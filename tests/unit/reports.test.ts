import { describe, expect, it } from "vitest"
import {
  parseReportPeriod,
  periodBounds,
  periodLabel,
  periodMonthCount,
  periodMonths,
  previousPeriod,
  serializeReportPeriod,
} from "@/lib/report-period"
import { buildInsights, type InsightInput, roughly } from "@/server/insights"

const today = "2026-12-13"
const plain = (text: string) => text.replace(/\u00a0/g, " ")

describe("report period (spec 8.1)", () => {
  it("defaults to the current month and ignores invalid values", () => {
    expect(parseReportPeriod({}, today)).toEqual({ kind: "month", month: "2026-12" })
    expect(parseReportPeriod({ mes: "2026-13" }, today)).toEqual({
      kind: "month",
      month: "2026-12",
    })
    expect(parseReportPeriod({ periodo: "trimestre", trimestre: "2026-T9" }, today)).toEqual({
      kind: "quarter",
      year: 2026,
      quarter: 4,
    })
    expect(parseReportPeriod({ periodo: "ano", ano: "abc" }, today)).toEqual({
      kind: "year",
      year: 2026,
    })
    expect(
      parseReportPeriod({ periodo: "personalizado", de: "2026-05-10", ate: "2026-01-01" }, today),
    ).toEqual({ kind: "custom", from: "2026-12-01", to: today })
    expect(
      parseReportPeriod({ periodo: "personalizado", de: "2020-01-01", ate: "2026-01-01" }, today)
        .kind,
    ).toBe("custom")
  })

  it("round-trips through the URL", () => {
    for (const p of [
      { kind: "month", month: "2026-02" },
      { kind: "quarter", year: 2025, quarter: 1 },
      { kind: "year", year: 2024 },
      { kind: "custom", from: "2026-03-05", to: "2026-04-20" },
    ] as const) {
      const params = Object.fromEntries(new URLSearchParams(serializeReportPeriod(p)))
      expect(parseReportPeriod(params, today)).toEqual(p)
    }
  })

  it("bounds, months and labels", () => {
    expect(periodBounds({ kind: "month", month: "2028-02" })).toEqual({
      from: "2028-02-01",
      to: "2028-02-29",
    })
    expect(periodBounds({ kind: "quarter", year: 2026, quarter: 4 })).toEqual({
      from: "2026-10-01",
      to: "2026-12-31",
    })
    expect(periodMonths({ kind: "custom", from: "2026-11-20", to: "2027-01-02" })).toEqual([
      "2026-11",
      "2026-12",
      "2027-01",
    ])
    expect(periodMonthCount({ kind: "year", year: 2026 })).toBe(12)
    expect(periodLabel({ kind: "quarter", year: 2026, quarter: 3 })).toBe("3º trimestre de 2026")
    expect(periodLabel({ kind: "month", month: "2026-03" })).toBe("Março de 2026")
    expect(periodLabel({ kind: "custom", from: "2026-03-05", to: "2026-04-20" })).toBe(
      "05/03/2026 a 20/04/2026",
    )
  })

  it("previous equivalent period: month, quarter across years, custom of the same length", () => {
    expect(previousPeriod({ kind: "month", month: "2026-01" })).toEqual({
      kind: "month",
      month: "2025-12",
    })
    expect(previousPeriod({ kind: "quarter", year: 2026, quarter: 1 })).toEqual({
      kind: "quarter",
      year: 2025,
      quarter: 4,
    })
    expect(previousPeriod({ kind: "year", year: 2026 })).toEqual({ kind: "year", year: 2025 })
    expect(previousPeriod({ kind: "custom", from: "2026-03-11", to: "2026-03-20" })).toEqual({
      kind: "custom",
      from: "2026-03-01",
      to: "2026-03-10",
    })
  })
})

const base = (over: Partial<InsightInput> = {}): InsightInput => ({
  noun: { this: "este mês", previous: "do mês passado" },
  isMonth: true,
  months: 1,
  incomeCents: 500000n,
  expenseCents: 450000n,
  previous: { incomeCents: 500000n, expenseCents: 480000n },
  categories: [],
  subscriptionsMonthlyCents: 0n,
  monthlyIncomeCents: 500000n,
  committedNextMonthCents: 0n,
  weekdayTotals: [0n, 0n, 0n, 0n, 0n, 0n, 0n],
  daysCovered: 30,
  overBudget: [],
  sources: [],
  cardShare: { current: 0, previous: null },
  link: ({ categoryId, accountId }) =>
    accountId ? `/transacoes?conta=${accountId}` : `/transacoes?categoria=${categoryId ?? ""}`,
  ...over,
})

const cat = (id: string, name: string, total: bigint, baseline: bigint, extra = {}) => ({
  id,
  name,
  parentId: null,
  budgetGroup: "lifestyle" as const,
  totalCents: total,
  baselineMonthlyCents: baseline,
  ...extra,
})

describe("insights (spec 8.3)", () => {
  it("category above the 3-month average, with a link to the filtered list", () => {
    const i = buildInsights(
      base({ categories: [cat("d", "Delivery", 52800n, 40000n, { parentId: "a" })] }),
    ).find((x) => x.id === "up:d")
    expect(i).toMatchObject({
      kind: "attention",
      text: "Seus gastos com Delivery foram 32% maiores que a média dos últimos 3 meses.",
      href: "/transacoes?categoria=d",
    })
  })

  it("ignores small differences and tiny averages", () => {
    const found = buildInsights(
      base({
        categories: [cat("a", "Café", 9000n, 4000n), cat("b", "Mercado", 110000n, 100000n)],
      }),
    )
    expect(found.some((i) => i.id.startsWith("up:"))).toBe(false)
  })

  it("savings rate: praise only when it goes up, warn when spending passes income", () => {
    const up = buildInsights(
      base({ expenseCents: 410000n, previous: { incomeCents: 500000n, expenseCents: 440000n } }),
    )
    expect(up[0]!.text).toBe(
      "Parabéns! Você poupou 18% da sua renda este mês, acima dos 12% do mês passado.",
    )
    const down = buildInsights(
      base({ expenseCents: 440000n, previous: { incomeCents: 500000n, expenseCents: 410000n } }),
    )
    expect(down.some((i) => i.id === "savings-rate")).toBe(false)
    const [negative] = buildInsights(base({ expenseCents: 520000n }))
    expect(negative!.kind).toBe("attention")
    expect(plain(negative!.text)).toBe("Você gastou R$ 200,00 a mais do que recebeu este mês.")
  })

  it("subscriptions, reduction tip, installments and weekday", () => {
    const list = buildInsights(
      base({
        subscriptionsMonthlyCents: 18970n,
        categories: [cat("r", "Restaurantes", 480000n / 1n, 470000n)],
        committedNextMonthCents: 234000n,
        weekdayTotals: [10000n, 10000n, 10000n, 10000n, 10000n, 40000n, 10000n],
      }),
    )
    const texts = list.map((i) => plain(i.text))
    expect(texts).toContain(
      "Assinaturas somam R$ 189,70 por mês, ou 3% da sua renda. Vale revisar se usa todas.",
    )
    expect(texts).toContain(
      "Reduzindo Restaurantes em 20%, você economizaria cerca de R$ 11.520,00 em um ano.",
    )
    expect(texts).toContain("Você já tem R$ 2.340,00 em parcelas comprometidas para o próximo mês.")
    expect(texts).toContain("Sexta-feira é o dia em que você mais gasta.")
    expect(list.length).toBeGreaterThanOrEqual(3)
    expect(list.length).toBeLessThanOrEqual(6)
    // Sorted by relevance.
    expect(list.map((i) => i.score)).toEqual([...list.map((i) => i.score)].sort((a, b) => b - a))
  })

  it("installments over 30% of the income are a warning; no weekday with too few days", () => {
    const list = buildInsights(
      base({
        committedNextMonthCents: 200000n,
        daysCovered: 10,
        weekdayTotals: [0n, 0n, 0n, 0n, 0n, 9n, 0n],
      }),
    )
    expect(list.find((i) => i.id === "installments")!.kind).toBe("attention")
    expect(list.some((i) => i.id === "weekday")).toBe(false)
  })

  it("over budget, and never only warnings when there is a tip", () => {
    const over = Array.from({ length: 3 }, (_, n) => ({
      categoryId: `b${n}`,
      name: `Cat ${n}`,
      budgetCents: 10000n,
      spentCents: 20000n + BigInt(n),
    }))
    const list = buildInsights(
      base({
        expenseCents: 600000n,
        overBudget: over,
        categories: [
          cat("x", "X", 90000n, 20000n),
          cat("y", "Y", 90000n, 30000n),
          cat("z", "Z", 90000n, 40000n),
        ],
        subscriptionsMonthlyCents: 5000n,
      }),
    )
    expect(list.filter((i) => i.id.startsWith("budget:"))).toHaveLength(2)
    expect(list.some((i) => i.kind !== "attention")).toBe(true)
  })

  it("credit cards taking a bigger slice of the spending", () => {
    const sources = [
      { id: "c", kind: "card" as const, name: "Roxinho", totalCents: 280000n },
      { id: "a", kind: "account" as const, name: "Banco", totalCents: 170000n },
    ]
    const find = (over: Partial<InsightInput>) =>
      buildInsights(base({ sources, ...over })).find(
        (i) => i.id === "card-share" || i.id.startsWith("source:"),
      )
    expect(find({ cardShare: { current: 62.2, previous: 48.9 } })).toMatchObject({
      id: "card-share",
      kind: "attention",
      text: "O cartão de crédito ficou com 62% dos seus gastos este mês, acima dos 48% do mês passado.",
      valueCents: 280000n,
    })
    // Small change, or nothing to compare with: says where most of the money went instead.
    for (const previous of [55, 0, null]) {
      expect(find({ cardShare: { current: 62.2, previous } })).toMatchObject({
        id: "source:c",
        kind: "tip",
        text: "62% dos seus gastos este mês saíram de Roxinho.",
        href: "/cartoes/c",
      })
    }
    const account = [
      { ...sources[0]!, totalCents: 100000n },
      { ...sources[1]!, totalCents: 350000n },
    ]
    expect(find({ sources: account })!.href).toBe("/transacoes?conta=a")
  })

  it("says nothing about accounts when there is only one, none stands out or little was spent", () => {
    const even = ["a", "b", "c"].map((id) => ({
      id,
      kind: "account" as const,
      name: id,
      totalCents: 150000n,
    }))
    const ids = (over: Partial<InsightInput>) => buildInsights(base(over)).map((i) => i.id)
    const isSource = (id: string) => id === "card-share" || id.startsWith("source:")
    expect(ids({ sources: even }).some(isSource)).toBe(false)
    expect(ids({ sources: [{ ...even[0]!, totalCents: 450000n }] }).some(isSource)).toBe(false)
    expect(
      ids({ expenseCents: 9000n, cardShare: { current: 90, previous: 10 } }).some(isSource),
    ).toBe(false)
  })

  it("rounds 'cerca de' amounts to R$ 10", () => {
    expect(roughly(114999n)).toBe(115000n)
    expect(roughly(114499n)).toBe(114000n)
  })
})
