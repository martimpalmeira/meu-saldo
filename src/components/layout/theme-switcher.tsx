"use client"

import { useSyncExternalStore } from "react"
import { usePersistedTheme } from "@/hooks/use-persisted-theme"
import { cn } from "@/lib/utils"
import { THEME_OPTIONS } from "./theme-menu"

const subscribe = () => () => {}

/** Segmented control for the theme (Claro / Escuro / Sistema). */
export function ThemeSwitcher({ className }: { className?: string }) {
  const { theme, setTheme } = usePersistedTheme()
  // The stored theme is only known on the client; avoid a hydration mismatch.
  const mounted = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  )
  const current = mounted ? (theme ?? "system") : undefined

  return (
    <div
      role="group"
      aria-label="Tema"
      className={cn("inline-flex rounded-lg border bg-muted p-1", className)}
    >
      {THEME_OPTIONS.map(({ value, label, icon: Icon }) => {
        const checked = current === value
        return (
          <button
            key={value}
            type="button"
            aria-pressed={checked}
            onClick={() => setTheme(value)}
            className={cn(
              "inline-flex h-9 items-center gap-2 rounded-md px-3 text-sm font-medium text-muted-foreground transition-colors",
              "hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring",
              checked && "bg-card text-foreground shadow-soft",
            )}
          >
            <Icon aria-hidden className="size-4" />
            <span>{value === "system" ? "Sistema" : label}</span>
          </button>
        )
      })}
    </div>
  )
}
