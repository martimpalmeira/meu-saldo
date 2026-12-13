import { ChevronRight } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { MORE_ITEMS } from "@/components/layout/nav-config"
import { ThemeSwitcher } from "@/components/layout/theme-switcher"
import { InstallInstructions } from "@/components/pwa/install-instructions"
import { PageHeader } from "@/components/shared/page-header"

export const metadata: Metadata = { title: "Mais" }

export default function MaisPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Mais" description="Todas as áreas do Meu Saldo." />
      <nav aria-label="Outras seções">
        <ul className="divide-y overflow-hidden rounded-xl border bg-card shadow-soft">
          {MORE_ITEMS.map(({ href, label, description, icon: Icon }) => (
            <li key={href}>
              <Link
                href={href}
                className="flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-muted focus-visible:bg-muted"
              >
                <span className="flex size-10 items-center justify-center rounded-lg bg-primary-soft text-primary-soft-foreground">
                  <Icon aria-hidden className="size-5" />
                </span>
                <span className="flex-1">
                  <span className="block font-medium">{label}</span>
                  <span className="block text-sm text-muted-foreground">{description}</span>
                </span>
                <ChevronRight aria-hidden className="size-4 text-muted-foreground" />
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <section className="space-y-3 rounded-xl border bg-card p-4 shadow-soft">
        <h2 className="text-base">Aparência</h2>
        <ThemeSwitcher />
      </section>
      <section className="space-y-3 rounded-xl border bg-card p-4 shadow-soft">
        <h2 className="text-base">Instalar o app</h2>
        <p className="text-sm text-muted-foreground">
          Com o Meu Saldo na tela inicial, ele abre em tela cheia, como um app.
        </p>
        <InstallInstructions />
      </section>
    </div>
  )
}
