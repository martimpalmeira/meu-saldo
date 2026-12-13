"use client"

import { Logo } from "@/components/brand/logo"
import { ErrorState } from "@/components/shared/error-state"

/** Errors on public pages (landing, sign-in...). */
export default function RootError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-6">
      <Logo />
      <ErrorState error={error} retry={retry} homeHref="/" />
    </main>
  )
}
