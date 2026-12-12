import type { LucideIcon } from "lucide-react"
import { Card } from "@/components/ui/card"
import { formatCents } from "@/lib/money"
import { cn } from "@/lib/utils"

const TONES = {
  neutral: "bg-primary-soft text-primary-soft-foreground",
  positive: "bg-positive/12 text-positive",
  negative: "bg-negative/12 text-negative",
  highlight: "bg-highlight/20 text-foreground",
} as const

export function StatCard({
  label,
  cents,
  icon: Icon,
  tone = "neutral",
  hint,
  className,
}: {
  label: string
  cents: number | bigint
  icon: LucideIcon
  tone?: keyof typeof TONES
  hint?: string
  className?: string
}) {
  return (
    <Card className={cn("gap-3 px-4", className)}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium text-muted-foreground">{label}</p>
        <span className={cn("flex size-8 items-center justify-center rounded-lg", TONES[tone])}>
          <Icon aria-hidden className="size-4" />
        </span>
      </div>
      <p className="money text-xl font-semibold tracking-tight md:text-2xl">{formatCents(cents)}</p>
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </Card>
  )
}
