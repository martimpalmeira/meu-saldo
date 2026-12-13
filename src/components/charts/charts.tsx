"use client"

import { useReducedMotion } from "motion/react"
import Link from "next/link"
import { useState } from "react"
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  LineChart,
  Pie,
  PieChart,
  ReferenceLine,
  XAxis,
  YAxis,
} from "recharts"
import { Button } from "@/components/ui/button"
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart"
import { formatCents } from "@/lib/money"
import { cn } from "@/lib/utils"

/*
 * Charts (spec 8.2) on Recharts through the shadcn chart container. Loaded on demand (see
 * lazy.tsx). Values arrive as numbers of cents. Specs from the dataviz guide: 2px lines,
 * bars <= 24px with 4px rounded ends, hairline solid grid, dashed reference lines in the
 * secondary text color, a legend for 2+ series and a tooltip on every mark.
 */

const money = (cents: number) => formatCents(Math.round(cents))

/** Short animation (project rule: 150–250ms), none for people who prefer reduced motion. */
function useChartMotion() {
  const reduced = useReducedMotion()
  return { isAnimationActive: !reduced, animationDuration: 250 } as const
}

/** Compact axis ticks: "R$ 2 mil", "R$ 850". */
function axisMoney(cents: number) {
  const reais = Math.abs(cents / 100)
  const sign = cents < 0 ? "\u2212" : ""
  if (reais >= 1000) {
    return `${sign}R$ ${(reais / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil`
  }
  return `${sign}R$ ${Math.round(reais).toLocaleString("pt-BR")}`
}

const catColor = (key: number) => `var(--cat-${key})`

function LegendKey({
  color,
  label,
  line = false,
}: {
  color: string
  label: string
  line?: boolean
}) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
      <span
        aria-hidden
        className={cn(
          "inline-block shrink-0",
          line ? "h-0.5 w-3.5 rounded-full" : "size-2.5 rounded-sm",
        )}
        style={{ background: color }}
      />
      {label}
    </span>
  )
}

export type DonutSlice = {
  id: string
  name: string
  color: number
  cents: number
  share: number
  href: string | null
}

/** Expenses by category (top 5 + "Outras"); each slice and legend row links to the list. */
export function CategoryDonut({
  slices,
  totalCents,
}: {
  slices: DonutSlice[]
  totalCents: number
}) {
  const [active, setActive] = useState<number | null>(null)
  const config: ChartConfig = Object.fromEntries(
    slices.map((s) => [s.id, { label: s.name, color: catColor(s.color) }]),
  )
  return (
    // Side by side only when the card is wide enough for the names (container query).
    <div className="@container">
      <div className="flex flex-col items-center gap-4 @md:flex-row">
        <div className="relative size-44 shrink-0">
          <ChartContainer config={config} className="aspect-square size-44" aria-hidden>
            <PieChart>
              <ChartTooltip
                cursor={false}
                content={
                  <ChartTooltipContent
                    hideLabel
                    formatter={(value, _name, item) => (
                      <span className="flex w-full items-center justify-between gap-3">
                        <span className="text-muted-foreground">{String(item.payload.name)}</span>
                        <span className="money font-semibold text-foreground">
                          {money(Number(value))}
                        </span>
                      </span>
                    )}
                  />
                }
              />
              <Pie
                data={slices}
                dataKey="cents"
                nameKey="name"
                innerRadius={58}
                outerRadius={84}
                paddingAngle={slices.length > 1 ? 2 : 0}
                stroke="var(--card)"
                strokeWidth={2}
                isAnimationActive={false}
                onMouseEnter={(_, i) => setActive(i)}
                onMouseLeave={() => setActive(null)}
              >
                {slices.map((s, i) => (
                  <Cell
                    key={s.id}
                    fill={catColor(s.color)}
                    opacity={active === null || active === i ? 1 : 0.45}
                  />
                ))}
              </Pie>
            </PieChart>
          </ChartContainer>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-xs text-muted-foreground">Total</span>
            <span className="text-sm font-semibold">{money(totalCents)}</span>
          </div>
        </div>
        <ul className="w-full min-w-0 space-y-1" aria-label="Despesas por categoria">
          {slices.map((s, i) => {
            const row = (
              <>
                <span
                  aria-hidden
                  className="size-2.5 shrink-0 rounded-sm"
                  style={{ background: catColor(s.color) }}
                />
                <span className="min-w-0 flex-1 truncate">{s.name}</span>
                <span className="money font-medium">{money(s.cents)}</span>
                <span className="w-12 text-right text-xs text-muted-foreground tabular-nums">
                  {s.share.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}%
                </span>
              </>
            )
            const cls = cn(
              "flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm",
              active === i && "bg-accent",
            )
            return (
              <li key={s.id} onMouseEnter={() => setActive(i)} onMouseLeave={() => setActive(null)}>
                {s.href ? (
                  <Link
                    href={s.href as never}
                    className={cn(
                      cls,
                      "hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                    )}
                    aria-label={`${s.name}: ${money(s.cents)}, ${Math.round(s.share)}% das despesas. Ver transações`}
                  >
                    {row}
                  </Link>
                ) : (
                  <div className={cls}>{row}</div>
                )}
              </li>
            )
          })}
        </ul>
      </div>
    </div>
  )
}

export type EvolutionPoint = {
  month: string
  label: string
  income: number
  expense: number
  result: number
}

/** Income × expenses per month (bars) with the result as a line; 6 or 12 months. */
export function EvolutionChart({ points }: { points: EvolutionPoint[] }) {
  const motionProps = useChartMotion()
  const [range, setRange] = useState<6 | 12>(6)
  const data = points.slice(-range)
  const config = {
    income: { label: "Receitas", color: "var(--chart-income)" },
    expense: { label: "Despesas", color: "var(--chart-expense)" },
    result: { label: "Resultado", color: "var(--foreground)" },
  } satisfies ChartConfig
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-3">
          <LegendKey color="var(--chart-income)" label="Receitas" />
          <LegendKey color="var(--chart-expense)" label="Despesas" />
          <LegendKey color="var(--foreground)" label="Resultado" line />
        </div>
        <div role="group" aria-label="Quantos meses mostrar" className="flex gap-1">
          {([6, 12] as const).map((n) => (
            <Button
              key={n}
              size="sm"
              variant={range === n ? "secondary" : "ghost"}
              aria-pressed={range === n}
              onClick={() => setRange(n)}
            >
              {n} meses
            </Button>
          ))}
        </div>
      </div>
      <ChartContainer config={config} className="aspect-auto h-64 w-full">
        <ComposedChart data={data} margin={{ left: 4, right: 8, top: 8 }} barGap={2}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} />
          <YAxis tickLine={false} axisLine={false} width={72} tickFormatter={axisMoney} />
          <ReferenceLine y={0} stroke="var(--border)" />
          <ChartTooltip
            content={
              <ChartTooltipContent
                formatter={(value, name) => (
                  <span className="flex w-full items-center justify-between gap-4">
                    <span className="text-muted-foreground">
                      {config[name as keyof typeof config]?.label ?? String(name)}
                    </span>
                    <span className="money font-semibold text-foreground">
                      {money(Number(value))}
                    </span>
                  </span>
                )}
              />
            }
          />
          <Bar
            {...motionProps}
            dataKey="income"
            fill="var(--color-income)"
            radius={[4, 4, 0, 0]}
            maxBarSize={24}
          />
          <Bar
            {...motionProps}
            dataKey="expense"
            fill="var(--color-expense)"
            radius={[4, 4, 0, 0]}
            maxBarSize={24}
          />
          <Line
            {...motionProps}
            dataKey="result"
            type="monotone"
            stroke="var(--color-result)"
            strokeWidth={2}
            dot={{ r: 4, strokeWidth: 2, stroke: "var(--card)", fill: "var(--color-result)" }}
          />
        </ComposedChart>
      </ChartContainer>
    </div>
  )
}

export type PacePoint = { day: number; current: number | null; average: number }

/** Cumulative spending this month × the average of the 3 previous months on the same day. */
export function PaceChart({ points }: { points: PacePoint[] }) {
  const motionProps = useChartMotion()
  const config = {
    current: { label: "Este mês", color: "var(--chart-expense)" },
    average: { label: "Média dos 3 meses anteriores", color: "var(--muted-foreground)" },
  } satisfies ChartConfig
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-3">
        <LegendKey color="var(--chart-expense)" label="Este mês" line />
        <LegendKey
          color="var(--muted-foreground)"
          label="Média dos 3 meses anteriores (tracejada)"
          line
        />
      </div>
      <ChartContainer config={config} className="aspect-auto h-56 w-full">
        <LineChart data={points} margin={{ left: 4, right: 8, top: 8 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis
            dataKey="day"
            type="number"
            domain={[1, points.length]}
            ticks={[1, 5, 10, 15, 20, 25, 30].filter((d) => d <= points.length)}
            tickLine={false}
            axisLine={false}
            tickMargin={8}
          />
          <YAxis tickLine={false} axisLine={false} width={72} tickFormatter={axisMoney} />
          <ChartTooltip
            content={
              <ChartTooltipContent
                labelFormatter={(_, payload) => `Dia ${payload[0]?.payload.day ?? ""}`}
                formatter={(value, name) => (
                  <span className="flex w-full items-center justify-between gap-4">
                    <span className="text-muted-foreground">
                      {config[name as keyof typeof config]?.label ?? String(name)}
                    </span>
                    <span className="money font-semibold text-foreground">
                      {money(Number(value))}
                    </span>
                  </span>
                )}
              />
            }
          />
          <Line
            {...motionProps}
            dataKey="average"
            type="monotone"
            stroke="var(--color-average)"
            strokeWidth={1.5}
            strokeDasharray="6 4"
            dot={false}
          />
          <Line
            {...motionProps}
            dataKey="current"
            type="monotone"
            stroke="var(--color-current)"
            strokeWidth={2}
            dot={false}
            connectNulls={false}
          />
        </LineChart>
      </ChartContainer>
    </div>
  )
}

export type StackSeries = { key: string; label: string; color: string }

/** Stacked columns (e.g. installments already booked per card in the next months). */
export function StackedColumns({
  points,
  series,
}: {
  points: (Record<string, number | string> & { label: string })[]
  series: StackSeries[]
}) {
  const motionProps = useChartMotion()
  const config: ChartConfig = Object.fromEntries(
    series.map((s) => [s.key, { label: s.label, color: s.color }]),
  )
  return (
    <div className="space-y-3">
      {series.length > 1 ? (
        <div className="flex flex-wrap gap-3">
          {series.map((s) => (
            <LegendKey key={s.key} color={s.color} label={s.label} />
          ))}
        </div>
      ) : null}
      <ChartContainer config={config} className="aspect-auto h-52 w-full">
        <BarChart data={points} margin={{ left: 4, right: 8, top: 8 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} />
          <YAxis tickLine={false} axisLine={false} width={72} tickFormatter={axisMoney} />
          <ChartTooltip
            content={
              <ChartTooltipContent
                formatter={(value, name) => (
                  <span className="flex w-full items-center justify-between gap-4">
                    <span className="text-muted-foreground">
                      {String(config[String(name)]?.label ?? name)}
                    </span>
                    <span className="money font-semibold text-foreground">
                      {money(Number(value))}
                    </span>
                  </span>
                )}
              />
            }
          />
          {series.map((s, i) => (
            <Bar
              {...motionProps}
              key={s.key}
              dataKey={s.key}
              stackId="a"
              fill={s.color}
              maxBarSize={24}
              stroke="var(--card)"
              strokeWidth={i < series.length - 1 ? 2 : 0}
              radius={i === series.length - 1 ? [4, 4, 0, 0] : 0}
            />
          ))}
        </BarChart>
      </ChartContainer>
    </div>
  )
}
