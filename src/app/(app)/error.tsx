"use client"

import { ErrorState } from "@/components/shared/error-state"

/** Errors inside the signed-in area keep the menu and header around the message. */
export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErrorState error={error} retry={retry} homeHref="/inicio" />
}
