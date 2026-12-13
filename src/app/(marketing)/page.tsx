import {
  ArrowRight,
  ChartPie,
  CreditCard,
  Download,
  EyeOff,
  Landmark,
  ShieldCheck,
  Smartphone,
  Target,
  Zap,
} from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import {
  BudgetMockup,
  InvoiceMockup,
  PhoneMockup,
  ReportMockup,
} from "@/components/marketing/app-mockups"
import { SiteFooter } from "@/components/marketing/site-footer"
import { SiteHeader } from "@/components/marketing/site-header"
import { Button } from "@/components/ui/button"

export const metadata: Metadata = {
  alternates: { canonical: "/" },
  openGraph: {
    title: "Meu Saldo: suas finanças sem complicação",
    description:
      "Registre gastos em segundos, planeje o mês com orçamentos, controle cartões e alcance suas metas.",
    locale: "pt_BR",
    type: "website",
  },
}

const BENEFITS = [
  {
    icon: Zap,
    title: "Registre em segundos",
    text: "Anote um gasto em poucos toques, de onde estiver. O app lembra a categoria para você.",
  },
  {
    icon: ChartPie,
    title: "Planeje o mês",
    text: "Defina orçamentos e veja quanto ainda pode gastar por dia, sem planilha.",
  },
  {
    icon: CreditCard,
    title: "Cartões sem susto",
    text: "Faturas, parcelas e limite disponível sempre à vista, com aviso antes do vencimento.",
  },
  {
    icon: Target,
    title: "Metas que saem do papel",
    text: "Guarde dinheiro com objetivos claros e saiba quanto separar por mês.",
  },
] as const

const SHOWCASE = [
  {
    title: "O cartão sob controle",
    text: "Cada compra cai na fatura certa, parcelas aparecem mês a mês e você sabe o limite que sobra.",
    mockup: InvoiceMockup,
  },
  {
    title: "Um orçamento que conversa com você",
    text: "Em vez de números soltos, o Meu Saldo diz quanto ainda dá para gastar hoje e avisa antes de estourar.",
    mockup: BudgetMockup,
  },
  {
    title: "Relatórios fáceis de entender",
    text: "Veja para onde foi o dinheiro, compare com o mês anterior e baixe em PDF ou planilha.",
    mockup: ReportMockup,
  },
] as const

const TRUST = [
  {
    icon: Landmark,
    title: "Sem senha do banco",
    text: "Você registra o que quiser. Nada de conectar conta bancária.",
  },
  {
    icon: EyeOff,
    title: "Sem anúncios",
    text: "Seus dados nunca são vendidos nem usados para propaganda.",
  },
  {
    icon: ShieldCheck,
    title: "Conta protegida",
    text: "Verificação em duas etapas, aviso de senha vazada e histórico de acessos.",
  },
  {
    icon: Download,
    title: "Seus dados, sua escolha",
    text: "Baixe tudo em planilha ou exclua a conta quando quiser.",
  },
] as const

export default function LandingPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main className="flex-1">
        <section
          aria-labelledby="hero-title"
          className="mx-auto grid w-full max-w-6xl items-center gap-12 px-4 py-10 md:px-6 lg:grid-cols-[1fr_auto] lg:py-16"
        >
          <div className="max-w-2xl space-y-6">
            <p className="inline-flex rounded-full bg-primary-soft px-3 py-1 text-sm font-medium text-primary-soft-foreground">
              Gestão financeira pessoal, sem complicação
            </p>
            <h1 id="hero-title" className="text-4xl leading-tight font-bold md:text-5xl">
              Entenda para onde vai o seu dinheiro e faça ele{" "}
              <span className="text-primary">render mais</span>.
            </h1>
            <p className="text-lg text-muted-foreground">
              O Meu Saldo ajuda você a registrar gastos, planejar o mês, controlar cartões e poupar
              com metas. Tudo em português claro, no celular ou no computador.
            </p>
            <div className="flex flex-wrap gap-3">
              <Button asChild size="lg">
                <Link href="/cadastro">
                  Criar conta grátis
                  <ArrowRight aria-hidden data-icon="inline-end" />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link href="/entrar">Já tenho conta</Link>
              </Button>
            </div>
            <p className="text-sm text-muted-foreground">
              Grátis, sem anúncios e sem pedir senha do banco.
            </p>
          </div>
          <PhoneMockup />
        </section>

        <section
          aria-labelledby="beneficios-title"
          className="mx-auto w-full max-w-6xl space-y-8 px-4 py-12 md:px-6"
        >
          <h2 id="beneficios-title" className="text-2xl font-bold md:text-3xl">
            Tudo o que você precisa, nada que atrapalhe
          </h2>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {BENEFITS.map(({ icon: Icon, title, text }) => (
              <li key={title} className="space-y-3 rounded-xl border bg-card p-5 shadow-soft">
                <span className="flex size-10 items-center justify-center rounded-lg bg-primary-soft text-primary-soft-foreground">
                  <Icon aria-hidden className="size-5" />
                </span>
                <h3 className="text-base font-semibold">{title}</h3>
                <p className="text-sm text-muted-foreground">{text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="como-title" className="border-y bg-card/60">
          <div className="mx-auto w-full max-w-6xl space-y-10 px-4 py-14 md:px-6">
            <h2 id="como-title" className="text-2xl font-bold md:text-3xl">
              Veja como fica no dia a dia
            </h2>
            <div className="grid gap-8 md:grid-cols-3">
              {SHOWCASE.map(({ title, text, mockup: Mockup }) => (
                <article key={title} className="space-y-4">
                  <Mockup />
                  <h3 className="text-lg font-semibold">{title}</h3>
                  <p className="text-muted-foreground">{text}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section
          aria-labelledby="confianca-title"
          className="mx-auto w-full max-w-6xl space-y-8 px-4 py-14 md:px-6"
        >
          <div className="max-w-2xl space-y-3">
            <h2 id="confianca-title" className="text-2xl font-bold md:text-3xl">
              Seu dinheiro é assunto seu
            </h2>
            <p className="text-muted-foreground">
              Privacidade não é detalhe. Leia a{" "}
              <Link
                href="/privacidade"
                className="font-medium text-foreground underline underline-offset-4"
              >
                Política de Privacidade
              </Link>{" "}
              em português claro.
            </p>
          </div>
          <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {TRUST.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-3">
                <Icon aria-hidden className="mt-0.5 size-5 shrink-0 text-primary" />
                <div className="space-y-1">
                  <h3 className="text-base font-semibold">{title}</h3>
                  <p className="text-sm text-muted-foreground">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section
          aria-labelledby="cta-title"
          className="mx-auto w-full max-w-6xl px-4 pb-16 md:px-6"
        >
          <div className="flex flex-col items-start gap-6 rounded-2xl bg-primary p-8 text-primary-foreground md:flex-row md:items-center md:justify-between md:p-10">
            <div className="space-y-2">
              <h2 id="cta-title" className="text-2xl font-bold md:text-3xl">
                Comece hoje, leva um minuto
              </h2>
              <p className="flex items-center gap-2">
                <Smartphone aria-hidden className="size-4" />
                Instale no celular e anote o próximo gasto na hora.
              </p>
            </div>
            <Button asChild size="lg" variant="secondary">
              <Link href="/cadastro">
                Criar conta grátis
                <ArrowRight aria-hidden data-icon="inline-end" />
              </Link>
            </Button>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  )
}
