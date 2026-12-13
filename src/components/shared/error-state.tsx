"use client"

import { RotateCcw, TriangleAlert } from "lucide-react"
import Link from "next/link"
import { useEffect } from "react"
import { Button } from "@/components/ui/button"

/**
 * Friendly error screen for error.tsx boundaries. Server errors arrive without details (Next
 * hides them); the `digest` code lets support find the matching server log. Nothing financial
 * is logged: only the error object Next already sanitized.
 */
export function ErrorState({
  error,
  retry,
  homeHref,
}: {
  error: unknown
  retry: () => void
  homeHref: "/" | "/inicio"
}) {
  useEffect(() => {
    console.error(error)
  }, [error])
  const digest =
    error instanceof Error && "digest" in error && typeof error.digest === "string"
      ? error.digest
      : null

  return (
    <div
      role="alert"
      className="mx-auto flex max-w-md flex-col items-center gap-5 py-16 text-center"
    >
      <span className="flex size-14 items-center justify-center rounded-2xl bg-warning/15 text-foreground">
        <TriangleAlert aria-hidden className="size-7" />
      </span>
      <div className="space-y-2">
        <h1 className="text-2xl">Algo deu errado por aqui</h1>
        <p className="text-muted-foreground">
          Não foi possível carregar esta tela. Seus dados estão seguros: tente de novo em instantes.
          Se continuar, verifique sua conexão.
        </p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <Button onClick={() => retry()}>
          <RotateCcw aria-hidden data-icon="inline-start" />
          Tentar de novo
        </Button>
        <Button asChild variant="outline">
          <Link href={homeHref}>Voltar para o início</Link>
        </Button>
      </div>
      {digest ? <p className="text-xs text-muted-foreground">Código do erro: {digest}</p> : null}
    </div>
  )
}
