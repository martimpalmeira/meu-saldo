"use client"

import { estimatePasswordStrength } from "@/lib/password-strength"
import { cn } from "@/lib/utils"

const COLORS = ["bg-negative", "bg-negative", "bg-warning", "bg-positive", "bg-positive"] as const
const TEXT = [
  "text-negative",
  "text-negative",
  "text-warning",
  "text-positive",
  "text-positive",
] as const

export function PasswordStrengthMeter({
  password,
  context,
}: {
  password: string
  context?: string[]
}) {
  if (!password) return null
  const { score, label, tips } = estimatePasswordStrength(password, context)
  return (
    <div className="space-y-1.5" aria-live="polite">
      <div className="flex gap-1" aria-hidden>
        {[0, 1, 2, 3].map((i) => (
          <span
            key={i}
            className={cn("h-1.5 flex-1 rounded-full bg-muted", score > i && COLORS[score])}
          />
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        Força da senha: <span className={cn("font-semibold", TEXT[score])}>{label}</span>
        {tips[0] ? <span className="block">{tips[0]}</span> : null}
      </p>
    </div>
  )
}
