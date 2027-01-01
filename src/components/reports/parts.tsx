import { ArrowDownRight, ArrowUpRight } from "lucide-react"
import { Card } from "@/components/ui/card"
import { formatCents } from "@/lib/money"
import { cn } from "@/lib/utils"

/* Building blocks shared by the report's sections. */

export function Section({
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

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="py-4 text-center text-sm text-muted-foreground">{children}</p>
}

/** Tiny 6-month trend for the categories table (de-emphasis hue, last month highlighted). */
export function Sparkline({ values, label }: { values: bigint[]; label: string }) {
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

export function Change({
  value,
  goodWhenUp = false,
}: {
  value: number | null
  goodWhenUp?: boolean
}) {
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

/** Tall segmented bar (one whole split in parts), with legend and accessible text. */
export function SegmentedBar({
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
