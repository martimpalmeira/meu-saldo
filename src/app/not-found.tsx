import { Compass } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { Logo } from "@/components/brand/logo"
import { Button } from "@/components/ui/button"

export const metadata: Metadata = { title: "Página não encontrada", robots: { index: false } }

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-8 px-6 py-12 text-center">
      <Logo />
      <div className="max-w-sm space-y-4">
        <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-primary-soft text-primary-soft-foreground">
          <Compass aria-hidden className="size-7" />
        </span>
        <h1 className="text-2xl">Não encontramos esta página</h1>
        <p className="text-muted-foreground">
          O endereço pode estar errado ou a página mudou de lugar.
        </p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <Button asChild>
          <Link href="/inicio">Ir para o início</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/">Página inicial do site</Link>
        </Button>
      </div>
    </main>
  )
}
