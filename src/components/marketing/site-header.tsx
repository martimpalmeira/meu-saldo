import Link from "next/link"
import { Logo } from "@/components/brand/logo"
import { Button } from "@/components/ui/button"

export function SiteHeader() {
  return (
    <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-5 md:px-6">
      <Link
        href="/"
        className="rounded-lg focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <Logo />
        <span className="sr-only">: página inicial</span>
      </Link>
      <nav aria-label="Conta" className="flex items-center gap-2">
        <Button asChild variant="ghost">
          <Link href="/entrar">Entrar</Link>
        </Button>
        <Button asChild className="max-sm:hidden">
          <Link href="/cadastro">Criar conta</Link>
        </Button>
      </nav>
    </header>
  )
}
