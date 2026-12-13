import { Progress } from "@/components/ui/progress"
import { formatCents } from "@/lib/money"
import { cn } from "@/lib/utils"

/** Used and available limit of a card (spec 7.5). */
export function LimitBar({
  limitCents,
  usedCents,
  className,
}: {
  limitCents: bigint
  usedCents: bigint
  className?: string
}) {
  const available = limitCents - usedCents
  const percent =
    limitCents > 0n ? Math.min(100, Number((usedCents * 10000n) / limitCents) / 100) : 0
  const over = available < 0n
  return (
    <div className={cn("space-y-1.5", className)}>
      <Progress
        value={percent}
        aria-label="Limite usado"
        aria-valuetext={`${formatCents(usedCents)} usados de ${formatCents(limitCents)}`}
        className={cn("h-2", over && "[&>div]:bg-negative")}
      />
      <p className="flex flex-wrap justify-between gap-x-3 text-sm text-muted-foreground">
        <span>
          {over ? "Acima do limite em " : "Disponível: "}
          <span className={cn("money font-medium text-foreground", over && "text-negative")}>
            {formatCents(over ? -available : available)}
          </span>
        </span>
        <span>
          Limite: <span className="money">{formatCents(limitCents)}</span>
        </span>
      </p>
    </div>
  )
}
