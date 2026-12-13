"use client"

import "./globals.css"
import { useEffect } from "react"

/**
 * Last resort when the root layout itself fails. It replaces the whole document, so it carries
 * its own <html>, styles and title, and a plain reload button (no app code is trusted here).
 */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error)
  }, [error])
  return (
    <html lang="pt-BR">
      <body className="flex min-h-dvh items-center justify-center bg-background px-6 text-foreground">
        <title>Algo deu errado · Meu Saldo</title>
        <main role="alert" className="max-w-md space-y-5 text-center">
          <h1 className="text-2xl font-bold">O Meu Saldo não conseguiu abrir</h1>
          <p className="text-muted-foreground">
            Seus dados estão seguros. Tente de novo em instantes.
          </p>
          <button
            type="button"
            onClick={() => retry()}
            className="h-11 rounded-lg bg-primary px-6 font-medium text-primary-foreground"
          >
            Tentar de novo
          </button>
        </main>
      </body>
    </html>
  )
}
