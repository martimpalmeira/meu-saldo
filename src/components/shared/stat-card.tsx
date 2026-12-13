import { type LucideIcon, TrendingDown, TrendingUp } from "lucide-react"
import { Card } from "@/components/ui/card"
import { formatCents } from "@/lib/money"
import { cn } from "@/lib/utils"

const TONES = {
  neutral: "bg-primary-soft text-primary-soft-foreground",
  positive: "bg-positive/12 text-positive",
  negative: "bg-negative/12 text-negative",
  highlight: "bg-highlight/20 text-foreground",
} as const

export type StatDelta = {
  /** Percent change (null when there is nothing to compare with). */
  percent: number | null
  /** Whether going up is good news (income, result) or bad news (expenses). */
  goodWhenUp: boolean
  /** "vs mês anterior" */
  label: string
}

/** "+12%" / "−8,5%": sign and arrow, never color alone. */
export function DeltaBadge({ delta }: { delta: StatDelta }) {
  if (delta.percent === null || !Number.isFinite(delta.percent)) {
    return <p className="text-xs text-muted-foreground">Sem dados para comparar</p>
  }
  const up = delta.percent > 0
  const flat = delta.percent === 0
  const good = flat ? null : up === delta.goodWhenUp
  const Icon = up ? TrendingUp : TrendingDown
  const value = Math.abs(delta.percent).toLocaleString("pt-BR", { maximumFractionDigits: 1 })
  return (
    <p className="flex items-center gap-1 text-xs text-muted-foreground">
      {flat ? null : (
        <Icon aria-hidden className={cn("size-3.5", good ? "text-positive" : "text-negative")} />
      )}
      <span
        className={cn(
          "font-medium",
          good === true && "text-positive",
          good === false && "text-negative",
        )}
      >
        {flat ? "0%" : `${up ? "+" : "−"}${value}%`}
      </span>
      {delta.label}
    </p>
  )
}

export function StatCard({
  label,
  cents,
  icon: Icon,
  tone = "neutral",
  hint,
  delta,
  className,
}: {
  label: string
  cents: number | bigint
  icon: LucideIcon
  tone?: keyof typeof TONES
  hint?: string
  delta?: StatDelta
  className?: string
}) {
  const negative = BigInt(cents) < 0n
  return (
    <Card className={cn("gap-3 px-4", className)}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium text-muted-foreground">{label}</p>
        <span className={cn("flex size-8 items-center justify-center rounded-lg", TONES[tone])}>
          <Icon aria-hidden className="size-4" />
        </span>
      </div>
      <p
        className={cn(
          "money text-xl font-semibold tracking-tight md:text-2xl",
          negative && "text-negative",
        )}
      >
        {formatCents(cents)}
      </p>
      {delta ? <DeltaBadge delta={delta} /> : null}
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </Card>
  )
}
