import { ArrowDownRight, ArrowUpRight, ChevronRight, PiggyBank, Scale } from "lucide-react"
import Link from "next/link"
import { EvolutionChart, PaceChart, StackedColumns } from "@/components/charts/lazy"
import { CategoryDonut, type DonutSlice } from "@/components/charts/lazy"
import { InsightList } from "@/components/dashboard/sections"
import { ProgressRing } from "@/components/goals/progress-ring"
import { IconChip } from "@/components/shared/icon-chip"
import { DeltaBadge, StatCard } from "@/components/shared/stat-card"
import { Card } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { budgetLevel } from "@/lib/budgets"
import { formatShortDate, type IsoDate, type IsoMonth, weekdayName } from "@/lib/dates"
import { goalPercent } from "@/lib/goals"
import { formatCents } from "@/lib/money"
import { cn } from "@/lib/utils"
import { percentChange, type Report } from "@/server/reports/report"

const SHORT_MONTH = new Intl.DateTimeFormat("pt-BR", { month: "short", timeZone: "UTC" })
const monthShort = (m: IsoMonth) =>
  SHORT_MONTH.format(new Date(`${m}-01T00:00:00Z`))
    .replace(".", "")
    .replace(/^./, (c) => c.toUpperCase())
const monthLong = (m: IsoMonth) =>
  new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${m}-01T00:00:00Z`),
  )

function Section({
  id,
  title,
  description,
  children,
  className,
}: {
  id: string
  title: string
  description?: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <Card role="region" aria-labelledby={id} className={cn("gap-4 px-4 py-4 md:px-5", className)}>
      <div className="space-y-0.5">
        <h2 id={id} className="font-semibold">
          {title}
        </h2>
        {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {children}
    </Card>
  )
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="py-4 text-center text-sm text-muted-foreground">{children}</p>
}

/** Tiny 6-month trend for the categories table (de-emphasis hue, last month highlighted). */
function Sparkline({ values, label }: { values: bigint[]; label: string }) {
  const nums = values.map(Number)
  const max = Math.max(...nums, 1)
  const w = 64
  const h = 20
  const step = w / Math.max(nums.length - 1, 1)
  const points = nums.map(
    (v, i) => `${(i * step).toFixed(1)},${(h - 2 - (v / max) * (h - 4)).toFixed(1)}`,
  )
  const last = points.at(-1)?.split(",")
  return (
    <svg
      width={w}
      height={h}
      viewBox={`0 0 ${w} ${h}`}
      role="img"
      aria-label={label}
      className="overflow-visible"
    >
      <polyline
        points={points.join(" ")}
        fill="none"
        stroke="var(--muted-foreground)"
        strokeWidth={1.5}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      {last ? <circle cx={last[0]} cy={last[1]} r={2.5} fill="var(--chart-expense)" /> : null}
    </svg>
  )
}

function Change({ value, goodWhenUp = false }: { value: number | null; goodWhenUp?: boolean }) {
  if (value === null) return <span className="text-xs text-muted-foreground">novo</span>
  if (value === 0) return <span className="text-xs text-muted-foreground">0%</span>
  const up = value > 0
  const good = up === goodWhenUp
  const Icon = up ? ArrowUpRight : ArrowDownRight
  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 text-xs font-medium tabular-nums",
        good ? "text-positive" : "text-negative",
      )}
    >
      <Icon aria-hidden className="size-3.5" />
      {up ? "+" : "−"}
      {Math.abs(value).toLocaleString("pt-BR", { maximumFractionDigits: 0 })}%
    </span>
  )
}

const VS = {
  month: "vs mês anterior",
  quarter: "vs trimestre anterior",
  year: "vs ano anterior",
  custom: "vs período anterior",
} as const

function SummarySection({ report }: { report: Report }) {
  const s = report.summary
  const vs = VS[report.period.kind]
  const prevRate =
    s.previous.income > 0n
      ? Number(((s.previous.income - s.previous.expense) * 1000n) / s.previous.income) / 10
      : null
  const hasHistory = s.average3.income !== 0n || s.average3.expense !== 0n
  const isMonth = report.period.kind === "month" && hasHistory
  return (
    <section aria-label="Resumo" className="space-y-3">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Receitas"
          cents={s.income}
          icon={ArrowUpRight}
          tone="positive"
          delta={{
            percent: percentChange(s.income, s.previous.income),
            goodWhenUp: true,
            label: vs,
          }}
        />
        <StatCard
          label="Despesas"
          cents={s.expense}
          icon={ArrowDownRight}
          tone="negative"
          delta={{
            percent: percentChange(s.expense, s.previous.expense),
            goodWhenUp: false,
            label: vs,
          }}
        />
        <StatCard
          label="Resultado"
          cents={s.result}
          icon={Scale}
          delta={{
            percent: percentChange(s.result, s.previous.result),
            goodWhenUp: true,
            label: vs,
          }}
        />
        <Card className="gap-3 px-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-medium text-muted-foreground">Taxa de poupança</p>
            <span className="flex size-8 items-center justify-center rounded-lg bg-highlight/20">
              <PiggyBank aria-hidden className="size-4" />
            </span>
          </div>
          <p
            className={cn(
              "text-xl font-semibold tracking-tight md:text-2xl",
              (s.savingsRate ?? 0) < 0 && "text-negative",
            )}
          >
            {s.savingsRate === null
              ? "—"
              : `${s.savingsRate < 0 ? "−" : ""}${Math.abs(s.savingsRate).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`}
          </p>
          <p className="text-xs text-muted-foreground">
            Resultado ÷ receitas.
            {prevRate !== null
              ? ` Antes: ${prevRate.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%.`
              : ""}
          </p>
        </Card>
      </div>
      {isMonth ? (
        <Card className="flex-row flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 text-sm">
          <span className="font-medium">Comparado à média dos 3 meses anteriores:</span>
          <span className="flex items-center gap-1.5">
            Receitas{" "}
            <DeltaBadge
              delta={{
                percent: percentChange(s.income, s.average3.income),
                goodWhenUp: true,
                label: "",
              }}
            />
          </span>
          <span className="flex items-center gap-1.5">
            Despesas{" "}
            <DeltaBadge
              delta={{
                percent: percentChange(s.expense, s.average3.expense),
                goodWhenUp: false,
                label: "",
              }}
            />
          </span>
          <span className="flex items-center gap-1.5">
            Resultado{" "}
            <DeltaBadge
              delta={{
                percent: percentChange(s.result, s.average3.result),
                goodWhenUp: true,
                label: "",
              }}
            />
          </span>
        </Card>
      ) : null}
    </section>
  )
}

function CategoriesSection({ report, link }: { report: Report; link: (id?: string) => string }) {
  const top = report.categories.slice(0, 5)
  const rest = report.categories.slice(5)
  const slices: DonutSlice[] = top.map((c) => ({
    id: c.id,
    name: c.name,
    color: c.color,
    cents: Number(c.totalCents),
    share: c.share,
    href: link(c.id),
  }))
  if (rest.length > 0) {
    slices.push({
      id: "outras",
      name: `Outras (${rest.length})`,
      color: 12,
      cents: Number(rest.reduce((a, c) => a + c.totalCents, 0n)),
      share: rest.reduce((a, c) => a + c.share, 0),
      href: null,
    })
  }
  return (
    <Section
      id="rel-categorias"
      title="Despesas por categoria"
      description={`Variação comparada ao período anterior (${report.previousLabel}). Toque numa categoria para ver as subcategorias.`}
    >
      {report.categories.length === 0 ? (
        <Empty>Nenhuma despesa no período.</Empty>
      ) : (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <CategoryDonut slices={slices} totalCents={Number(report.summary.expense)} />
          <div className="min-w-0">
            <div className="hidden grid-cols-[minmax(0,1fr)_7rem_3.5rem_4rem_4.5rem] gap-2 border-b pb-2 text-xs font-medium text-muted-foreground sm:grid">
              <span>Categoria</span>
              <span className="text-right">Valor</span>
              <span className="text-right">%</span>
              <span className="text-right">Variação</span>
              <span className="text-right">6 meses</span>
            </div>
            <ul className="divide-y">
              {report.categories.map((c) => {
                const row = (
                  <span className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 py-2 text-sm sm:grid-cols-[minmax(0,1fr)_7rem_3.5rem_4rem_4.5rem]">
                    <span className="flex min-w-0 items-center gap-2">
                      <IconChip icon={c.icon} color={c.color} size="sm" />
                      <span className="truncate font-medium">{c.name}</span>
                      {c.children.length > 0 ? (
                        <ChevronRight
                          aria-hidden
                          className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90"
                        />
                      ) : null}
                    </span>
                    <span className="text-right money font-medium">
                      {formatCents(c.totalCents)}
                    </span>
                    <span className="col-start-1 text-xs text-muted-foreground sm:col-start-auto sm:text-right sm:text-sm">
                      {c.share.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%
                      <span className="sm:hidden"> do total</span>
                    </span>
                    <span className="text-right">
                      <Change value={c.change} />
                    </span>
                    <span className="hidden justify-end sm:flex">
                      <Sparkline values={c.sparkline} label={`Últimos 6 meses de ${c.name}`} />
                    </span>
                  </span>
                )
                return (
                  <li key={c.id}>
                    {c.children.length > 0 ? (
                      <details className="group">
                        <summary className="cursor-pointer list-none rounded-lg hover:bg-accent/60 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none [&::-webkit-details-marker]:hidden">
                          {row}
                        </summary>
                        <ul className="mb-2 ml-10 space-y-1 border-l pl-3">
                          {c.children.map((child) => (
                            <li
                              key={child.id}
                              className="flex items-center justify-between gap-2 text-sm"
                            >
                              <Link
                                href={link(child.id) as never}
                                className="min-w-0 truncate underline-offset-4 hover:underline"
                              >
                                {child.name}
                              </Link>
                              <span className="flex items-center gap-3">
                                <span className="money">{formatCents(child.totalCents)}</span>
                                <Change value={child.change} />
                              </span>
                            </li>
                          ))}
                        </ul>
                      </details>
                    ) : (
                      row
                    )}
                  </li>
                )
              })}
            </ul>
          </div>
        </div>
      )}
    </Section>
  )
}

function EvolutionSection({ report }: { report: Report }) {
  const points = report.evolution.map((e) => ({
    month: e.month,
    label: monthShort(e.month),
    income: Number(e.income),
    expense: Number(e.expense),
    result: Number(e.result),
  }))
  return (
    <Section
      id="rel-evolucao"
      title="Evolução"
      description="Receitas e despesas por mês, com o resultado."
    >
      <EvolutionChart points={points} />
      <details className="text-sm">
        <summary className="cursor-pointer text-muted-foreground">Ver em tabela</summary>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-right">
            <thead className="text-xs text-muted-foreground">
              <tr>
                <th className="py-1 text-left font-medium">Mês</th>
                <th className="font-medium">Receitas</th>
                <th className="font-medium">Despesas</th>
                <th className="font-medium">Resultado</th>
              </tr>
            </thead>
            <tbody className="money">
              {report.evolution.map((e) => (
                <tr key={e.month} className="border-t">
                  <td className="py-1 text-left">{monthLong(e.month)}</td>
                  <td>{formatCents(e.income)}</td>
                  <td>{formatCents(e.expense)}</td>
                  <td className={cn(e.result < 0n && "text-negative")}>{formatCents(e.result)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </Section>
  )
}

function PaceSection({ report, today }: { report: Report; today: IsoDate }) {
  if (!report.pace) return null
  const lastKnown = [...report.pace].reverse().find((p) => p.current !== null)
  const diff = lastKnown ? percentChange(lastKnown.current!, lastKnown.average) : null
  const points = report.pace.map((p) => ({
    day: p.day,
    current: p.current === null ? null : Number(p.current),
    average: Number(p.average),
  }))
  const inProgress = report.to >= today && report.from <= today
  return (
    <Section
      id="rel-ritmo"
      title="Ritmo de gastos"
      description="Quanto você já gastou no mês, dia a dia, comparado à média dos 3 meses anteriores no mesmo dia."
    >
      {lastKnown && diff !== null ? (
        <p className="text-sm">
          {inProgress ? `Até o dia ${lastKnown.day}, você gastou ` : "No mês, você gastou "}
          <span className="money font-semibold">{formatCents(lastKnown.current!)}</span>
          {Math.abs(diff) < 5
            ? ", parecido com o normal."
            : diff > 0
              ? `, ${Math.round(diff)}% mais rápido que o normal.`
              : `, ${Math.round(-diff)}% abaixo do normal.`}
        </p>
      ) : null}
      <PaceChart points={points} />
    </Section>
  )
}

const WEEK_SHORT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"]

function CalendarSection({ report }: { report: Report }) {
  const days = report.calendar
  const values = days
    .map((d) => d.totalCents)
    .filter((v) => v > 0n)
    .sort((a, b) => (a < b ? -1 : 1))
  const q = (p: number) => values[Math.min(values.length - 1, Math.floor(values.length * p))] ?? 0n
  const cuts = [q(0.25), q(0.5), q(0.75)]
  const level = (v: bigint) =>
    v <= 0n ? 0 : v <= cuts[0]! ? 1 : v <= cuts[1]! ? 2 : v <= cuts[2]! ? 3 : 4
  const fills = [
    "var(--muted)",
    "color-mix(in oklab, var(--chart-expense) 25%, var(--card))",
    "color-mix(in oklab, var(--chart-expense) 50%, var(--card))",
    "color-mix(in oklab, var(--chart-expense) 75%, var(--card))",
    "var(--chart-expense)",
  ]
  const firstWeekday = days[0] ? new Date(`${days[0].date}T00:00:00Z`).getUTCDay() : 0
  const cells: ({ date: IsoDate; totalCents: bigint } | null)[] = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...days,
  ]
  const weeks = Math.ceil(cells.length / 7)
  const busiest = [...days].sort((a, b) => (b.totalCents > a.totalCents ? 1 : -1))[0]
  const wk = report.weekdayTotals
  const wkMax = wk.reduce((a, b) => (b > a ? b : a), 0n)
  const topWeekday = wk.indexOf(wkMax)
  return (
    <Section
      id="rel-calendario"
      title="Calendário de gastos"
      description="Cada quadrado é um dia (pela data da compra); quanto mais forte, mais você gastou."
    >
      {values.length === 0 ? (
        <Empty>Nenhum gasto no período.</Empty>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[auto_minmax(0,1fr)]">
          <div className="min-w-0 space-y-2">
            <div className="flex gap-2 overflow-x-auto pb-1">
              <div
                aria-hidden
                className="grid shrink-0 grid-rows-7 gap-[3px] text-[10px] leading-[14px] text-muted-foreground"
              >
                {WEEK_SHORT.map((d) => (
                  <span key={d}>{d}</span>
                ))}
              </div>
              <div
                aria-hidden
                className="grid grid-flow-col grid-rows-7 gap-[3px]"
                style={{ gridTemplateColumns: `repeat(${weeks}, 14px)` }}
              >
                {cells.map((c, i) =>
                  c ? (
                    <span
                      key={c.date}
                      title={`${formatShortDate(c.date)}: ${formatCents(c.totalCents)}`}
                      className="size-3.5 rounded-[3px]"
                      style={{ background: fills[level(c.totalCents)] }}
                    />
                  ) : (
                    <span key={`pad-${i}`} className="size-3.5" />
                  ),
                )}
              </div>
            </div>
            <div aria-hidden className="flex items-center gap-1 text-[10px] text-muted-foreground">
              Menos
              {fills.map((f) => (
                <span key={f} className="size-3 rounded-[3px]" style={{ background: f }} />
              ))}
              Mais
            </div>
          </div>
          <div className="space-y-3 text-sm">
            {busiest && busiest.totalCents > 0n ? (
              <p>
                Dia com mais gastos:{" "}
                <span className="font-medium">{formatShortDate(busiest.date)}</span> (
                {weekdayName(busiest.date)}),{" "}
                <span className="money font-semibold">{formatCents(busiest.totalCents)}</span>.
              </p>
            ) : null}
            <ul aria-label="Gastos por dia da semana" className="space-y-1.5">
              {wk.map((v, i) => (
                <li
                  key={WEEK_SHORT[i]}
                  className="grid grid-cols-[2.5rem_minmax(0,1fr)_6.5rem] items-center gap-2"
                >
                  <span
                    className={cn(
                      "text-xs",
                      i === topWeekday ? "font-semibold" : "text-muted-foreground",
                    )}
                  >
                    {WEEK_SHORT[i]}
                  </span>
                  <span className="h-2 rounded-full bg-muted">
                    <span
                      className="block h-2 rounded-full"
                      style={{
                        width: `${wkMax > 0n ? Number((v * 100n) / wkMax) : 0}%`,
                        background: "var(--chart-expense)",
                      }}
                    />
                  </span>
                  <span className="text-right money text-xs">{formatCents(v)}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </Section>
  )
}

function TopExpensesSection({ report }: { report: Report }) {
  return (
    <Section
      id="rel-maiores"
      title="Maiores despesas"
      description="As 10 maiores do período (parcelas contam uma a uma)."
    >
      {report.topExpenses.length === 0 ? (
        <Empty>Nenhuma despesa no período.</Empty>
      ) : (
        <ol className="divide-y">
          {report.topExpenses.map((t, i) => (
            <li key={t.id} className="flex items-center gap-3 py-2">
              <span className="w-5 text-right text-xs text-muted-foreground tabular-nums">
                {i + 1}
              </span>
              <IconChip icon={t.categoryIcon ?? "other"} color={t.categoryColor ?? 12} size="sm" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">
                  {t.description || t.categoryName}
                  {t.installmentTotal && t.installmentTotal > 1
                    ? ` (${t.installmentNumber}/${t.installmentTotal})`
                    : ""}
                </span>
                <span className="block truncate text-xs text-muted-foreground">
                  {formatShortDate(t.date)} · {t.categoryName} · {t.cardName ?? t.accountName}
                </span>
              </span>
              <span className="money text-sm font-semibold">{formatCents(t.amountCents)}</span>
            </li>
          ))}
        </ol>
      )}
    </Section>
  )
}

const LEVEL_BAR = {
  ok: "[&>div]:bg-positive",
  warning: "[&>div]:bg-warning",
  over: "[&>div]:bg-negative",
} as const

function BudgetsSection({ report }: { report: Report }) {
  return (
    <Section
      id="rel-orcamento"
      title="Orçamento × realizado"
      description={
        report.period.kind === "month" ? undefined : "Soma dos orçamentos dos meses do período."
      }
    >
      {report.budgets.length === 0 ? (
        <Empty>Nenhum orçamento no período.</Empty>
      ) : (
        <ul className="space-y-3">
          {report.budgets.map((b) => {
            const level = budgetLevel(b.spentCents, b.budgetCents)
            const percent = b.budgetCents > 0n ? Number((b.spentCents * 100n) / b.budgetCents) : 0
            return (
              <li key={b.id} className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="truncate font-medium">{b.name}</span>
                  <span className="text-muted-foreground">
                    <span className="money text-foreground">{formatCents(b.spentCents)}</span> de{" "}
                    <span className="money">{formatCents(b.budgetCents)}</span>
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Progress
                    value={Math.min(100, percent)}
                    aria-label={`Orçamento de ${b.name}`}
                    aria-valuetext={`${percent}% usado`}
                    className={cn("h-2 flex-1", LEVEL_BAR[level])}
                  />
                  <span
                    className={cn(
                      "w-11 text-right text-xs font-medium tabular-nums",
                      level === "over" && "text-negative",
                      level === "warning" && "text-warning",
                    )}
                  >
                    {percent}%
                  </span>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </Section>
  )
}

/** Tall segmented bar (one whole split in parts), with legend and accessible text. */
function SegmentedBar({
  parts,
  label,
}: {
  parts: { key: string; name: string; cents: bigint; color: string; text: string }[]
  label: string
}) {
  const total = parts.reduce((a, p) => a + p.cents, 0n)
  if (total <= 0n) return <Empty>Nada no período.</Empty>
  return (
    <div className="space-y-3">
      <div
        role="img"
        aria-label={`${label}: ${parts.map((p) => `${p.name} ${formatCents(p.cents)}`).join(", ")}`}
        className="flex h-7 gap-0.5 overflow-hidden rounded"
      >
        {parts
          .filter((p) => p.cents > 0n)
          .map((p) => {
            const share = Number((p.cents * 1000n) / total) / 10
            return (
              <span
                key={p.key}
                title={`${p.name}: ${formatCents(p.cents)}`}
                className="flex items-center rounded px-2 text-xs font-semibold"
                style={{ width: `${share}%`, background: p.color, color: p.text }}
              >
                {share >= 12 ? `${Math.round(share)}%` : ""}
              </span>
            )
          })}
      </div>
      <ul className="grid gap-1.5 text-sm sm:grid-cols-3">
        {parts.map((p) => (
          <li key={p.key} className="flex items-center gap-2">
            <span
              aria-hidden
              className="size-2.5 shrink-0 rounded-sm"
              style={{ background: p.color }}
            />
            <span className="text-muted-foreground">{p.name}</span>
            <span className="ml-auto money font-medium sm:ml-0">{formatCents(p.cents)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function FixedVariableSection({ report }: { report: Report }) {
  const f = report.fixedVariable
  return (
    <Section
      id="rel-fixos"
      title="Fixos × variáveis"
      description="Quanto veio de lançamentos recorrentes, de parcelas e de gastos avulsos."
    >
      <SegmentedBar
        label="Despesas por tipo"
        parts={[
          {
            key: "recurring",
            name: "Recorrentes",
            cents: f.recurring,
            color: "var(--chart-income)",
            text: "#fff",
          },
          {
            key: "installments",
            name: "Parcelas",
            cents: f.installments,
            color: "var(--chart-violet)",
            text: "#fff",
          },
          {
            key: "oneOff",
            name: "Avulsos",
            cents: f.oneOff,
            color: "var(--chart-expense)",
            text: "#fff",
          },
        ]}
      />
    </Section>
  )
}

function FiftySection({ report }: { report: Report }) {
  const { incomeCents, real, reference } = report.fiftyThirtyTwenty
  const rows = [
    {
      key: "essentials",
      name: "Essenciais",
      target: 50,
      real: real.essentials,
      ref: reference.essentials,
    },
    {
      key: "lifestyle",
      name: "Estilo de vida",
      target: 30,
      real: real.lifestyle,
      ref: reference.lifestyle,
    },
    {
      key: "savings",
      name: "Poupar e investir",
      target: 20,
      real: real.savings,
      ref: reference.savings,
    },
  ] as const
  return (
    <Section
      id="rel-503020"
      title="Regra 50/30/20"
      description="Como sua renda se dividiu, pelos grupos das categorias. Poupar inclui o que sobrou no período."
    >
      {incomeCents <= 0n ? (
        <Empty>Sem receitas no período para comparar.</Empty>
      ) : (
        <ul className="space-y-3">
          {rows.map((r) => {
            const pct = Number((r.real * 1000n) / incomeCents) / 10
            return (
              <li key={r.key} className="space-y-1.5">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
                  <span className="font-medium">{r.name}</span>
                  <span className="text-muted-foreground">
                    <span className="font-semibold text-foreground">
                      {pct.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}%
                    </span>{" "}
                    (<span className="money">{formatCents(r.real)}</span>) · referência {r.target}%
                  </span>
                </div>
                <div className="relative h-2 rounded-full bg-muted">
                  <span
                    className="block h-2 rounded-full bg-primary"
                    style={{ width: `${Math.min(100, pct)}%` }}
                  />
                  <span
                    aria-hidden
                    className="absolute -top-1 h-4 w-0.5 rounded bg-muted-foreground"
                    style={{ left: `${r.target}%` }}
                    title={`Referência: ${r.target}%`}
                  />
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </Section>
  )
}

function CardsSection({ report }: { report: Report }) {
  const { billed, committed } = report.cards
  if (billed.length === 0) return null
  const series = billed.map((c) => ({
    key: c.cardId,
    label: c.name,
    color: `var(--cat-${c.color})`,
  }))
  const points = committed.map((m) => ({
    label: monthShort(m.month),
    ...Object.fromEntries(billed.map((c) => [c.cardId, Number(m.byCard[c.cardId] ?? 0n)])),
  }))
  const anyCommitted = committed.some((m) => m.totalCents > 0n)
  return (
    <Section
      id="rel-cartoes"
      title="Cartões"
      description="Total faturado no período e parcelas já comprometidas nos próximos meses."
    >
      <ul className="grid gap-2 sm:grid-cols-2">
        {billed.map((c) => (
          <li
            key={c.cardId}
            className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm"
          >
            <span
              aria-hidden
              className="size-2.5 rounded-sm"
              style={{ background: `var(--cat-${c.color})` }}
            />
            <span className="flex-1 truncate font-medium">{c.name}</span>
            <span className="money font-semibold">{formatCents(c.totalCents)}</span>
          </li>
        ))}
      </ul>
      {anyCommitted ? (
        <div className="space-y-2">
          <h3 className="text-sm font-medium">Parcelas comprometidas</h3>
          <StackedColumns points={points} series={series} />
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            {committed.map((m) => (
              <li key={m.month}>
                {monthShort(m.month)}:{" "}
                <span className="money text-foreground">{formatCents(m.totalCents)}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Nenhuma parcela futura nos cartões.</p>
      )}
    </Section>
  )
}

function GoalsSection({ report }: { report: Report }) {
  if (report.goals.length === 0) return null
  return (
    <Section
      id="rel-metas"
      title="Metas"
      description="Progresso atual e quanto entrou ou saiu no período."
    >
      <ul className="grid gap-3 sm:grid-cols-2">
        {report.goals.map((g) => {
          const percent = goalPercent(g.savedCents, g.targetCents)
          return (
            <li key={g.id} className="flex items-center gap-3">
              <ProgressRing
                percent={percent}
                color={g.color}
                size={52}
                label={`${percent}% da meta ${g.name}`}
              />
              <div className="min-w-0 text-sm">
                <p className="truncate font-medium">{g.name}</p>
                <p className="text-xs text-muted-foreground">
                  <span className="money text-foreground">{formatCents(g.savedCents)}</span> de{" "}
                  <span className="money">{formatCents(g.targetCents)}</span>
                </p>
                <p className="text-xs text-muted-foreground">
                  No período:{" "}
                  <span
                    className={cn(
                      "money font-medium",
                      g.periodCents > 0n && "text-positive",
                      g.periodCents < 0n && "text-negative",
                    )}
                  >
                    {g.periodCents > 0n ? "+ " : ""}
                    {formatCents(g.periodCents)}
                  </span>
                </p>
              </div>
            </li>
          )
        })}
      </ul>
    </Section>
  )
}

function IncomeSection({ report, link }: { report: Report; link: (id?: string) => string }) {
  return (
    <Section id="rel-receitas" title="Receitas por fonte">
      {report.incomeSources.length === 0 ? (
        <Empty>Nenhuma receita no período.</Empty>
      ) : (
        <ul className="space-y-2.5">
          {report.incomeSources.map((s) => (
            <li key={s.id} className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-sm">
                <Link
                  href={link(s.id).replace("tipo=despesa", "tipo=receita") as never}
                  className="flex min-w-0 items-center gap-2 underline-offset-4 hover:underline"
                >
                  <IconChip icon={s.icon} color={s.color} size="sm" />
                  <span className="truncate font-medium">{s.name}</span>
                </Link>
                <span>
                  <span className="money font-semibold">{formatCents(s.totalCents)}</span>{" "}
                  <span className="text-xs text-muted-foreground">
                    {s.share.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}%
                  </span>
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-muted">
                <span
                  className="block h-1.5 rounded-full"
                  style={{ width: `${s.share}%`, background: "var(--chart-income)" }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Section>
  )
}

export function ReportView({ report, today }: { report: Report; today: IsoDate }) {
  const base =
    report.period.kind === "month"
      ? `mes=${report.period.month}`
      : `de=${report.from}&ate=${report.to}`
  const link = (categoryId?: string) =>
    `/transacoes?${base}&tipo=despesa${categoryId ? `&categoria=${categoryId}` : ""}`
  return (
    <div className="space-y-6">
      <SummarySection report={report} />
      {report.insights.length > 0 ? (
        <Section id="rel-insights" title="O que chamou atenção">
          <InsightList insights={report.insights} />
        </Section>
      ) : null}
      <CategoriesSection report={report} link={link} />
      <EvolutionSection report={report} />
      <div className="grid gap-6 xl:grid-cols-2">
        <PaceSection report={report} today={today} />
        <BudgetsSection report={report} />
      </div>
      <CalendarSection report={report} />
      <div className="grid gap-6 xl:grid-cols-2">
        <TopExpensesSection report={report} />
        <div className="space-y-6">
          <FixedVariableSection report={report} />
          <FiftySection report={report} />
        </div>
      </div>
      <CardsSection report={report} />
      <div className="grid gap-6 xl:grid-cols-2">
        <GoalsSection report={report} />
        <IncomeSection report={report} link={link} />
      </div>
    </div>
  )
}
