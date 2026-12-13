import {
  ChevronRight,
  Database,
  type LucideIcon,
  Settings2,
  ShieldCheck,
  UserRound,
} from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { ComingSoon } from "@/components/shared/coming-soon"
import { PageHeader } from "@/components/shared/page-header"
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

export const metadata: Metadata = { title: "Configurações" }

type Section = {
  icon: LucideIcon
  title: string
  description: string
} & (
  | { href: "/configuracoes/perfil" | "/configuracoes/preferencias" | "/configuracoes/seguranca" }
  | { phase: string }
)

const SECTIONS: Section[] = [
  {
    icon: UserRound,
    title: "Perfil",
    description: "Seu nome, foto e e-mail.",
    href: "/configuracoes/perfil",
  },
  {
    icon: Settings2,
    title: "Preferências",
    description: "Tema, fuso horário e primeiro dia da semana.",
    href: "/configuracoes/preferencias",
  },
  {
    icon: ShieldCheck,
    title: "Segurança",
    description: "Senha, verificação em duas etapas e aparelhos conectados.",
    href: "/configuracoes/seguranca",
  },
  {
    icon: Database,
    title: "Seus dados",
    description: "Exporte tudo ou exclua sua conta quando quiser.",
    phase: "Fase 8",
  },
]

export default function ConfiguracoesPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title="Configurações"
        description="Perfil, preferências, segurança e seus dados."
      />
      <ul className="space-y-3">
        {SECTIONS.map((section) => {
          const { icon: Icon, title, description } = section
          const body = (
            <CardHeader className="flex flex-row items-center gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary-soft-foreground">
                <Icon aria-hidden className="size-5" />
              </span>
              <div className="min-w-0 flex-1 space-y-1">
                <CardTitle className="text-base">{title}</CardTitle>
                <CardDescription>{description}</CardDescription>
              </div>
              {"href" in section ? (
                <ChevronRight aria-hidden className="size-5 text-muted-foreground" />
              ) : (
                <ComingSoon phase={section.phase} />
              )}
            </CardHeader>
          )
          return (
            <li key={title}>
              {"href" in section ? (
                <Link
                  href={section.href}
                  className="group block rounded-xl focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  <Card className="transition-colors group-hover:border-primary/40">{body}</Card>
                </Link>
              ) : (
                <Card>{body}</Card>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
