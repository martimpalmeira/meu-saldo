import { Database, Palette, ShieldCheck, UserRound } from "lucide-react"
import type { Metadata } from "next"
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
    phase: "Fase 1",
  },
  {
    icon: ShieldCheck,
    title: "Segurança",
    description: "Senha, verificação em duas etapas e sessões ativas.",
    phase: "Fase 1",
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
      <div className="grid gap-3 md:grid-cols-3">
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
