import { ChevronRight, Database, Palette, ShieldCheck, UserRound } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { ThemeSwitcher } from "@/components/layout/theme-switcher"
import { ComingSoon } from "@/components/shared/coming-soon"
import { PageHeader } from "@/components/shared/page-header"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

export const metadata: Metadata = { title: "Configurações" }

const SECTIONS = [
  {
    icon: UserRound,
    title: "Perfil",
    description: "Seu nome, e-mail e foto.",
    phase: "Fase 2",
  },
  {
    icon: Database,
    title: "Seus dados",
    description: "Exporte tudo ou exclua sua conta quando quiser.",
    phase: "Fase 8",
  },
] as const

export default function ConfiguracoesPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Configurações" description="Perfil, segurança, aparência e seus dados." />
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Palette aria-hidden className="size-4 text-primary" />
            Aparência
          </CardTitle>
          <CardDescription>
            Escolha entre tema claro, escuro ou o mesmo do seu aparelho.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ThemeSwitcher />
        </CardContent>
      </Card>
      <Link
        href="/configuracoes/seguranca"
        className="group block rounded-xl focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <Card className="transition-colors group-hover:border-primary/40">
          <CardHeader className="flex flex-row items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-lg bg-primary-soft text-primary-soft-foreground">
              <ShieldCheck aria-hidden className="size-5" />
            </span>
            <div className="flex-1 space-y-1">
              <CardTitle className="text-base">Segurança</CardTitle>
              <CardDescription>
                Senha, verificação em duas etapas e aparelhos conectados.
              </CardDescription>
            </div>
            <ChevronRight aria-hidden className="size-5 text-muted-foreground" />
          </CardHeader>
        </Card>
      </Link>
      <div className="grid gap-3 md:grid-cols-2">
        {SECTIONS.map(({ icon: Icon, title, description, phase }) => (
          <Card key={title}>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Icon aria-hidden className="size-4 text-primary" />
                {title}
              </CardTitle>
              <CardDescription>{description}</CardDescription>
            </CardHeader>
            <CardContent>
              <ComingSoon phase={phase} />
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}
