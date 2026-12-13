import { ArrowDownRight, ArrowLeftRight, ArrowUpRight } from "lucide-react"
import { formatCents } from "@/lib/money"
import { cn } from "@/lib/utils"

type Kind = "expense" | "income" | "transfer"

/**
 * Amount with sign, icon and color (spec 2: never color alone). Expenses "− R$ 10,00",
 * incomes "+ R$ 10,00", transfers without sign unless a direction is given.
 */
export function SignedAmount({
  kind,
  cents,
  direction,
  className,
}: {
  kind: Kind
  cents: bigint
  /** For transfers seen from one account: money in or out of it. */
  direction?: "in" | "out"
  className?: string
}) {
  const sign =
    kind === "income" || (kind === "transfer" && direction === "in")
      ? "+"
      : kind === "expense" || (kind === "transfer" && direction === "out")
        ? "−"
        : ""
  const Icon = kind === "transfer" ? ArrowLeftRight : sign === "+" ? ArrowUpRight : ArrowDownRight
  const label = kind === "expense" ? "Despesa" : kind === "income" ? "Receita" : "Transferência"
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 money font-semibold whitespace-nowrap",
        kind === "expense" && "text-negative",
        kind === "income" && "text-positive",
        className,
      )}
    >
      <Icon aria-hidden className="size-4 shrink-0" />
      <span className="sr-only">{label}: </span>
      {sign ? `${sign} ` : ""}
      {formatCents(cents)}
    </span>
  )
}

/** Net value (a day total, a result): sign from the value itself. */
export function NetAmount({ cents, className }: { cents: bigint; className?: string }) {
  const negative = cents < 0n
  const abs = negative ? -cents : cents
  return (
    <span className={cn("money whitespace-nowrap", negative && "text-negative", className)}>
      {negative ? "− " : cents > 0n ? "+ " : ""}
      {formatCents(abs)}
    </span>
  )
}
