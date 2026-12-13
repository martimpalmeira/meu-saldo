import { ArrowRight, ChartPie, CreditCard, Target, Zap } from "lucide-react"
import Link from "next/link"
import { Logo } from "@/components/brand/logo"
import { Button } from "@/components/ui/button"

const BENEFITS = [
  {
    icon: Zap,
    title: "Registre em segundos",
    text: "Anote um gasto em poucos toques, de onde estiver.",
  },
  {
    icon: ChartPie,
    title: "Planeje o mês",
    text: "Defina orçamentos e veja quanto ainda pode gastar por dia.",
  },
  {
    icon: CreditCard,
    title: "Cartões sem susto",
    text: "Faturas, parcelas e limite disponível sempre à vista.",
  },
  {
    icon: Target,
    title: "Metas que saem do papel",
    text: "Guarde dinheiro com objetivos claros e acompanhe o progresso.",
  },
] as const

// Simple landing page. The full version (mockups, terms, privacy) arrives in Fase 9.
export default function LandingPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-5 md:px-6">
        <Logo />
        <Button asChild variant="ghost">
          <Link href="/entrar">Entrar</Link>
        </Button>
      </header>
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center gap-14 px-4 py-12 md:px-6">
        <section className="max-w-2xl space-y-6">
          <p className="inline-flex rounded-full bg-primary-soft px-3 py-1 text-sm font-medium text-primary-soft-foreground">
            Gestão financeira pessoal, sem complicação
          </p>
          <h1 className="text-4xl leading-tight font-bold md:text-5xl">
            Entenda para onde vai o seu dinheiro e faça ele{" "}
            <span className="text-primary">render mais</span>.
          </h1>
          <p className="text-lg text-muted-foreground">
            O Meu Saldo ajuda você a registrar gastos, planejar o mês, controlar cartões e poupar
            com metas. Tudo em português claro, no celular ou no computador.
          </p>
          <Button asChild size="lg">
            <Link href="/cadastro">
              Começar agora
              <ArrowRight aria-hidden data-icon="inline-end" />
            </Link>
          </Button>
        </section>
        <section aria-label="Benefícios" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {BENEFITS.map(({ icon: Icon, title, text }) => (
            <div key={title} className="space-y-3 rounded-xl border bg-card p-5 shadow-soft">
              <span className="flex size-10 items-center justify-center rounded-lg bg-primary-soft text-primary-soft-foreground">
                <Icon aria-hidden className="size-5" />
              </span>
              <h2 className="text-base">{title}</h2>
              <p className="text-sm text-muted-foreground">{text}</p>
            </div>
          ))}
        </section>
      </main>
      <footer className="border-t py-6 text-center text-sm text-muted-foreground">
        Meu Saldo · Feito para o seu bolso
      </footer>
    </div>
  )
}
