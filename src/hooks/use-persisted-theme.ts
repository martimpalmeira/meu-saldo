"use client"

import { useTheme } from "next-themes"
import { useCallback } from "react"
import { saveThemeAction } from "@/server/actions/profile"

type Theme = "light" | "dark" | "system"

/**
 * next-themes applies the theme instantly (localStorage, no flash); we also save it in the
 * user's preferences so a new device starts with the same choice.
 */
export function usePersistedTheme() {
  const { theme, setTheme } = useTheme()
  const set = useCallback(
    (value: string) => {
      setTheme(value)
      if (value === "light" || value === "dark" || value === "system") {
        void saveThemeAction({ theme: value satisfies Theme }).catch(() => {})
      }
    },
    [setTheme],
  )
  return { theme, setTheme: set }
}
