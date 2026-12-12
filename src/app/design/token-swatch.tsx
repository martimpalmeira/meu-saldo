"use client"

import { useEffect, useRef, useState } from "react"
import { contrastRatio } from "@/lib/color-contrast"
import { cn } from "@/lib/utils"

type Props = {
  token: string
  label: string
  /** Token used as background when measuring contrast (default: card/surface). */
  against?: string
  /** Minimum ratio: 4.5 for text, 3 for UI shapes. */
  min?: number
}

/** Shows a CSS variable's live value and its WCAG contrast against a background token. */
export function TokenSwatch({ token, label, against = "card", min = 4.5 }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const [info, setInfo] = useState<{ value: string; ratio: number | null } | null>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const styles = getComputedStyle(el)
    const value = styles.getPropertyValue(`--${token}`).trim()
    const bg = styles.getPropertyValue(`--${against}`).trim()
    let ratio: number | null = null
    try {
      ratio = token === against ? null : contrastRatio(value, bg)
    } catch {
      ratio = null
    }
    setInfo({ value, ratio })
  }, [token, against])

  const passes = info?.ratio == null || info.ratio >= min

  return (
    <div ref={ref} className="flex items-center gap-3 rounded-lg border bg-card p-2.5">
      <span
        className="size-10 shrink-0 rounded-md border"
        style={{ background: `var(--${token})` }}
        aria-hidden
      />
      <div className="min-w-0 flex-1 text-xs">
        <p className="truncate font-semibold text-foreground">{label}</p>
        <p className="font-mono text-muted-foreground">
          --{token} {info?.value ?? ""}
        </p>
      </div>
      {info?.ratio != null ? (
        <span
          className={cn(
            "rounded-md px-1.5 py-0.5 money text-xs font-semibold",
            passes ? "bg-positive/12 text-positive" : "bg-negative/12 text-negative",
          )}
          title={`Contraste contra --${against} (mínimo ${min}:1)`}
        >
          {info.ratio.toFixed(2)}:1 {passes ? "✓" : "✗"}
        </span>
      ) : null}
    </div>
  )
}
