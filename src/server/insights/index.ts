import { formatCents } from "@/lib/money"

/*
 * Automatic insights (spec 8.3): deterministic rules over already-aggregated numbers, no AI.
 * Pure functions: the report gathers the data, these decide what is worth saying. Each rule
 * returns at most a few candidates with a score; `buildInsights` keeps the best 3 to 6.
 */

export type InsightKind = "positive" | "attention" | "tip"

export type Insight = {
  id: string
  kind: InsightKind
  text: string
  /** The main amount of the sentence, for display next to it. */
  valueCents: bigint | null
  /** Filtered view that backs the sentence. */
  href: string | null
  score: number
}

export type InsightCategory = {
  id: string
  name: string
  /** null for top-level categories. */
  parentId: string | null
  budgetGroup: "essentials" | "lifestyle" | "savings" | null
  /** Spent in the period. */
  totalCents: bigint
  /** Average spent per month in the 3 months before the period. */
  baselineMonthlyCents: bigint
}

export type InsightInput = {
  /** Wording for the period: "este mês" / "do mês passado"... */
  noun: { this: string; previous: string }
  isMonth: boolean
  /** Length of the period in months (fractional for custom ranges). */
  months: number
  incomeCents: bigint
  expenseCents: bigint
  previous: { incomeCents: bigint; expenseCents: bigint }
  categories: InsightCategory[]
  /** Monthly cost of active recurring expenses in "Assinaturas e serviços". */
  subscriptionsMonthlyCents: bigint
  /** Reference income per month (onboarding, or the average of the period). */
  monthlyIncomeCents: bigint
  /** Installments already booked for the next month (from today). */
  committedNextMonthCents: bigint
  /** Spending per weekday (0 = Sunday) by purchase date, and how many days that covers. */
  weekdayTotals: bigint[]
  daysCovered: number
  overBudget: { categoryId: string; name: string; budgetCents: bigint; spentCents: bigint }[]
  /** Spending by account and card. */
  sources: { id: string; kind: "account" | "card"; name: string; totalCents: bigint }[]
  /** Percent of the spending made on credit cards (previous: null when nothing was spent). */
  cardShare: { current: number; previous: number | null }
  /** Builds the link to the filtered transactions list. */
  link: (filters: {
    categoryId?: string
    accountId?: string
    type?: "despesa" | "receita"
  }) => string
}

const WEEKDAYS = [
  "Domingo",
  "Segunda-feira",
  "Terça-feira",
  "Quarta-feira",
  "Quinta-feira",
  "Sexta-feira",
  "Sábado",
]

/** Whole percent of a / b (floor, b > 0). */
const pct = (a: bigint, b: bigint) => Number((a * 100n) / b)

/** Rounds to the nearest R$ 10, for "cerca de" amounts. */
export const roughly = (cents: bigint) => ((cents + 500n) / 1000n) * 1000n

/** Average per month for the period, as cents. */
const perMonth = (cents: bigint, months: number) => BigInt(Math.round(Number(cents) / months))

function categoryTrends(input: InsightInput): Insight[] {
  const out: Insight[] = []
  const flagged = new Set<string>()
  // Subcategories first: "Delivery" says more than "Alimentação".
  const ordered = [...input.categories].sort(
    (a, b) => Number(a.parentId === null) - Number(b.parentId === null),
  )
  const comparison = input.isMonth
    ? "a média dos últimos 3 meses"
    : "a sua média mensal dos 3 meses anteriores"
  for (const c of ordered) {
    // Tiny averages make noisy percentages (R$ 10 → R$ 45 is not news).
    if (c.baselineMonthlyCents < 5000n) continue
    if (c.parentId === null && ordered.some((x) => x.parentId === c.id && flagged.has(x.id)))
      continue
    const monthly = perMonth(c.totalCents, input.months)
    const diff = monthly - c.baselineMonthlyCents
    const change = pct(diff < 0n ? -diff : diff, c.baselineMonthlyCents)
    if (diff >= 5000n && change >= 25) {
      flagged.add(c.id)
      out.push({
        id: `up:${c.id}`,
        kind: "attention",
        text: `Seus gastos com ${c.name} foram ${change}% maiores que ${comparison}.`,
        valueCents: c.totalCents,
        href: input.link({ categoryId: c.id, type: "despesa" }),
        score: 60 + Math.min(change, 100) / 4,
      })
    } else if (diff <= -5000n && change >= 20 && c.baselineMonthlyCents >= 20000n) {
      flagged.add(c.id)
      out.push({
        id: `down:${c.id}`,
        kind: "positive",
        text: `Você gastou ${change}% menos com ${c.name} que ${comparison}.`,
        valueCents: c.totalCents,
        href: input.link({ categoryId: c.id, type: "despesa" }),
        score: 30 + Math.min(change, 100) / 5,
      })
    }
  }
  return out
}

function savings(input: InsightInput): Insight[] {
  const result = input.incomeCents - input.expenseCents
  if (input.incomeCents > 0n && result < 0n) {
    return [
      {
        id: "negative-result",
        kind: "attention",
        text: `Você gastou ${formatCents(-result)} a mais do que recebeu ${input.noun.this}.`,
        valueCents: -result,
        href: input.link({ type: "despesa" }),
        score: 90,
      },
    ]
  }
  if (input.incomeCents <= 0n) return []
  const rate = pct(result, input.incomeCents)
  if (rate < 10) return []
  const prevIncome = input.previous.incomeCents
  const prevRate =
    prevIncome > 0n ? pct(prevIncome - input.previous.expenseCents, prevIncome) : null
  if (prevRate !== null && prevRate >= rate) return []
  const tail =
    prevRate !== null && prevRate > 0 ? `, acima dos ${prevRate}% ${input.noun.previous}` : ""
  return [
    {
      id: "savings-rate",
      kind: "positive",
      text: `Parabéns! Você poupou ${rate}% da sua renda ${input.noun.this}${tail}.`,
      valueCents: result,
      href: null,
      score: 70,
    },
  ]
}

function subscriptions(input: InsightInput): Insight[] {
  if (input.subscriptionsMonthlyCents <= 0n || input.monthlyIncomeCents <= 0n) return []
  const share = pct(input.subscriptionsMonthlyCents, input.monthlyIncomeCents)
  return [
    {
      id: "subscriptions",
      kind: "tip",
      text: `Assinaturas somam ${formatCents(input.subscriptionsMonthlyCents)} por mês, ou ${Math.max(share, 1)}% da sua renda. Vale revisar se usa todas.`,
      valueCents: input.subscriptionsMonthlyCents,
      href: "/recorrentes",
      score: 40 + Math.min(share, 20),
    },
  ]
}

function reductionTip(input: InsightInput): Insight[] {
  const candidates = input.categories
    // Most specific categories only (a parent with subcategories repeats their money).
    .filter(
      (c) => c.budgetGroup === "lifestyle" && !input.categories.some((x) => x.parentId === c.id),
    )
    .map((c) => ({ c, monthly: perMonth(c.totalCents, input.months) }))
    .filter((x) => x.monthly >= 20000n)
    .sort((a, b) => (b.monthly > a.monthly ? 1 : b.monthly < a.monthly ? -1 : 0))
  const top = candidates[0]
  if (!top) return []
  const yearly = roughly((top.monthly * 20n * 12n) / 100n)
  return [
    {
      id: `reduce:${top.c.id}`,
      kind: "tip",
      text: `Reduzindo ${top.c.name} em 20%, você economizaria cerca de ${formatCents(yearly)} em um ano.`,
      valueCents: yearly,
      href: input.link({ categoryId: top.c.id, type: "despesa" }),
      score: 35,
    },
  ]
}

function installments(input: InsightInput): Insight[] {
  if (input.committedNextMonthCents <= 0n) return []
  const heavy =
    input.monthlyIncomeCents > 0n &&
    pct(input.committedNextMonthCents, input.monthlyIncomeCents) >= 30
  return [
    {
      id: "installments",
      kind: heavy ? "attention" : "tip",
      text: `Você já tem ${formatCents(input.committedNextMonthCents)} em parcelas comprometidas para o próximo mês.`,
      valueCents: input.committedNextMonthCents,
      href: "/cartoes",
      score: heavy ? 65 : 45,
    },
  ]
}

function weekday(input: InsightInput): Insight[] {
  if (input.daysCovered < 28) return []
  const total = input.weekdayTotals.reduce((a, b) => a + b, 0n)
  if (total <= 0n) return []
  let best = 0
  input.weekdayTotals.forEach((v, i) => {
    if (v > input.weekdayTotals[best]!) best = i
  })
  // Only worth saying when that day clearly stands out (30% above an even split).
  if (input.weekdayTotals[best]! * 7n * 10n < total * 13n) return []
  return [
    {
      id: "weekday",
      kind: "tip",
      text: `${WEEKDAYS[best]} é o dia em que você mais gasta.`,
      valueCents: input.weekdayTotals[best]!,
      href: null,
      score: 25,
    },
  ]
}

function budgets(input: InsightInput): Insight[] {
  return input.overBudget
    .map((b) => ({ ...b, over: b.spentCents - b.budgetCents }))
    .filter((b) => b.over > 0n)
    .sort((a, b) => (b.over > a.over ? 1 : -1))
    .slice(0, 2)
    .map((b) => ({
      id: `budget:${b.categoryId}`,
      kind: "attention" as const,
      text: `Você passou ${formatCents(b.over)} do orçamento de ${b.name}.`,
      valueCents: b.over,
      href: input.link({ categoryId: b.categoryId, type: "despesa" }),
      score: 80,
    }))
}

/** At most one: credit cards taking a bigger slice, or one account/card with most of it. */
function paymentSources(input: InsightInput): Insight[] {
  // Small totals swing too much to mean anything.
  if (input.expenseCents < 10000n) return []
  const { current, previous } = input.cardShare
  if (previous !== null && previous > 0 && current >= 40 && current - previous >= 10) {
    return [
      {
        id: "card-share",
        kind: "attention",
        text: `O cartão de crédito ficou com ${Math.floor(current)}% dos seus gastos ${input.noun.this}, acima dos ${Math.floor(previous)}% ${input.noun.previous}.`,
        valueCents: input.sources
          .filter((s) => s.kind === "card")
          .reduce((a, s) => a + s.totalCents, 0n),
        href: "/cartoes",
        score: 42,
      },
    ]
  }
  const used = input.sources.filter((s) => s.totalCents > 0n)
  const top = used.reduce<(typeof used)[number] | null>(
    (best, s) => (best && best.totalCents >= s.totalCents ? best : s),
    null,
  )
  if (!top || used.length < 2) return []
  const topShare = pct(top.totalCents, input.expenseCents)
  if (topShare < 50) return []
  return [
    {
      id: `source:${top.id}`,
      kind: "tip",
      text: `${topShare}% dos seus gastos ${input.noun.this} saíram de ${top.name}.`,
      valueCents: top.totalCents,
      href:
        top.kind === "card"
          ? `/cartoes/${top.id}`
          : input.link({ accountId: top.id, type: "despesa" }),
      score: 27,
    },
  ]
}

/** 3 to 6 insights, most relevant first (fewer only when there is not enough to say). */
export function buildInsights(input: InsightInput, max = 6): Insight[] {
  const all = [
    ...savings(input),
    ...budgets(input),
    ...categoryTrends(input),
    ...installments(input),
    ...subscriptions(input),
    ...reductionTip(input),
    ...paymentSources(input),
    ...weekday(input),
  ]
  // Keep at most two trend insights so one busy month does not crowd out the rest.
  let trends = 0
  const ranked = all
    .sort((a, b) => b.score - a.score)
    .filter((i) => {
      if (!i.id.startsWith("up:") && !i.id.startsWith("down:")) return true
      trends += 1
      return trends <= 2
    })
  const chosen = ranked.slice(0, max)
  // Not only warnings: when there is something positive or a tip to say, one of them stays.
  if (chosen.length === max && chosen.every((i) => i.kind === "attention")) {
    const lighter = ranked.slice(max).find((i) => i.kind !== "attention")
    if (lighter) chosen[max - 1] = lighter
  }
  return chosen
}
