"use client"

import { useTheme } from "next-themes"
import { useEffect } from "react"

const STORAGE_KEY = "meu-saldo-theme"

/** On a device that never chose a theme, applies the one saved in the user's preferences. */
export function ThemeSync({ theme }: { theme: "light" | "dark" | "system" }) {
  const { setTheme } = useTheme()
  useEffect(() => {
    try {
      if (!localStorage.getItem(STORAGE_KEY)) setTheme(theme)
    } catch {
      // Storage blocked (private mode): keep the system theme.
    }
  }, [theme, setTheme])
  return null
}
