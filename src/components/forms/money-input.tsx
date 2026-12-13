"use client"

import { Minus, Plus } from "lucide-react"
import { Input } from "@/components/ui/input"
import { applyMaskedEdit, formatCentsInput } from "@/lib/money"
import { cn } from "@/lib/utils"

type MoneyInputProps = Omit<React.ComponentProps<"input">, "value" | "onChange" | "type"> & {
  value: bigint
  onValueChange: (cents: bigint) => void
  /** Shows a +/− toggle (e.g. an overdrawn account balance). */
  allowNegative?: boolean
}

/**
 * Brazilian currency field (spec 2): typing 1234 shows R$ 12,34. Digits only, so the
 * numeric keypad opens on phones. The amount is kept as integer cents (bigint).
 */
export function MoneyInput({
  value,
  onValueChange,
  allowNegative = false,
  className,
  ...props
}: MoneyInputProps) {
  const negative = value < 0n
  const abs = negative ? -value : value
  const display = `${negative ? "− " : ""}${formatCentsInput(abs)}`
  const apply = (cents: bigint, neg = negative) =>
    onValueChange(neg && cents !== 0n ? -cents : cents)

  return (
    <div className="flex gap-2">
      {allowNegative ? (
        <button
          type="button"
          onClick={() => apply(abs, !negative)}
          aria-pressed={negative}
          aria-label={
            negative
              ? "Valor negativo. Tocar para deixar positivo"
              : "Valor positivo. Tocar para deixar negativo"
          }
          className={cn(
            "flex h-10 w-11 shrink-0 items-center justify-center rounded-lg border border-input bg-card",
            negative ? "border-negative/50 text-negative" : "text-muted-foreground",
          )}
        >
          {negative ? (
            <Minus aria-hidden className="size-4" />
          ) : (
            <Plus aria-hidden className="size-4" />
          )}
        </button>
      ) : null}
      <Input
        {...props}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        value={display}
        onChange={(e) => {
          const next = e.target.value
          // Typing "-" (or deleting the "−") flips the sign where negatives are allowed.
          const minusSigns = (next.match(/[-−]/g) ?? []).length
          const flip = allowNegative && minusSigns !== (negative ? 1 : 0)
          apply(applyMaskedEdit(display, next, value), flip ? !negative : negative)
        }}
        onFocus={(e) => {
          const el = e.currentTarget
          requestAnimationFrame(() => el.setSelectionRange(el.value.length, el.value.length))
        }}
        className={cn("text-right money text-base", negative && "text-negative", className)}
      />
    </div>
  )
}
