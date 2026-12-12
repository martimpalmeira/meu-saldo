import { ArrowDownRight, ArrowUpRight, Bell, PiggyBank, Plus, Target, Wallet } from "lucide-react"
import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { Logo, LogoMark } from "@/components/brand/logo"
import { EmptyState } from "@/components/shared/empty-state"
import { StatCard } from "@/components/shared/stat-card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Progress } from "@/components/ui/progress"
import { Switch } from "@/components/ui/switch"
import { formatCents } from "@/lib/money"
import { cn } from "@/lib/utils"
import { TokenSwatch } from "./token-swatch"

export const metadata: Metadata = { title: "Design system", robots: { index: false } }

const TEXT_TOKENS = [
  ["foreground", "Texto"],
  ["muted-foreground", "Texto secundário"],
  ["primary", "Primária"],
  ["positive", "Positivo (receitas)"],
  ["negative", "Negativo (despesas)"],
  ["warning", "Alerta"],
] as const

const SURFACE_TOKENS = [
  ["background", "Fundo"],
  ["card", "Superfície"],
  ["primary-soft", "Primária suave"],
  ["highlight", "Destaque (âmbar)"],
  ["border", "Borda"],
] as const

const CATEGORY_COUNT = 12

function Showcase({ theme }: { theme: "light" | "dark" }) {
  return (
    <section
      className={cn(theme, "space-y-8 rounded-2xl border bg-background p-5 text-foreground md:p-8")}
      aria-label={theme === "light" ? "Tema claro" : "Tema escuro"}
    >
      <div className="flex items-center justify-between">
        <Logo />
        <Badge variant="secondary">{theme === "light" ? "Claro" : "Escuro"}</Badge>
      </div>

      <div className="space-y-3">
        <h2 className="text-lg">Cores de texto (mín. 4,5:1 sobre a superfície)</h2>
        <div className="grid gap-2 sm:grid-cols-2">
          {TEXT_TOKENS.map(([token, label]) => (
            <TokenSwatch key={token} token={token} label={label} />
          ))}
          <TokenSwatch token="primary-foreground" label="Texto sobre primária" against="primary" />
          <TokenSwatch
            token="primary-soft-foreground"
            label="Texto sobre primária suave"
            against="primary-soft"
          />
          <TokenSwatch
            token="highlight-foreground"
            label="Texto sobre destaque"
            against="highlight"
          />
          <TokenSwatch token="input" label="Borda de campo (mín. 3:1)" min={3} />
        </div>
      </div>

      <div className="space-y-3">
        <h2 className="text-lg">Superfícies</h2>
        <div className="grid gap-2 sm:grid-cols-2">
          {SURFACE_TOKENS.map(([token, label]) => (
            <TokenSwatch key={token} token={token} label={label} against={token} />
          ))}
        </div>
      </div>

      <div className="space-y-3">
        <h2 className="text-lg">Cores de categoria</h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {Array.from({ length: CATEGORY_COUNT }, (_, i) => (
            <TokenSwatch key={i} token={`cat-${i + 1}`} label={`Categoria ${i + 1}`} />
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <h2 className="text-lg">Tipografia: Plus Jakarta Sans</h2>
        <p className="text-4xl font-bold tracking-tight">Título 700</p>
        <p className="text-2xl font-semibold tracking-tight">Subtítulo 600</p>
        <p className="font-medium">Texto 500: Você já usou 85% do orçamento de Restaurantes.</p>
        <p className="text-muted-foreground">
          Texto 400: Ainda faltam 9 dias no mês. Tom amigável, positivo e sem jargão.
        </p>
        <div className="grid w-fit grid-cols-1 gap-0.5 text-right money text-lg">
          <span>{formatCents(123456)}</span>
          <span>{formatCents(9990)}</span>
          <span className="text-negative">{formatCents(-111111)}</span>
        </div>
      </div>

      <div className="space-y-3">
        <h2 className="text-lg">Botões</h2>
        <div className="flex flex-wrap gap-2">
          <Button>
            <Plus aria-hidden data-icon="inline-start" />
            Novo lançamento
          </Button>
          <Button variant="secondary">Secundário</Button>
          <Button variant="outline">Contorno</Button>
          <Button variant="ghost">Fantasma</Button>
          <Button variant="destructive">Excluir</Button>
          <Button variant="link">Link</Button>
          <Button size="icon" variant="outline" aria-label="Notificações">
            <Bell aria-hidden />
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor={`valor-${theme}`}>Quanto você gastou?</Label>
          <Input
            id={`valor-${theme}`}
            inputMode="numeric"
            placeholder="R$ 0,00"
            className="money"
          />
        </div>
        <div className="flex items-center gap-3 pt-6">
          <Switch id={`pago-${theme}`} defaultChecked />
          <Label htmlFor={`pago-${theme}`}>Já foi pago</Label>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Badge>Padrão</Badge>
        <Badge variant="secondary">Pendente</Badge>
        <Badge variant="outline">Parcela 1/3</Badge>
        <Badge className="bg-highlight text-highlight-foreground">Meta atingida</Badge>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Saldo total" cents={1254390} icon={Wallet} />
        <StatCard label="Receitas" cents={850000} icon={ArrowUpRight} tone="positive" />
        <StatCard label="Despesas" cents={612345} icon={ArrowDownRight} tone="negative" />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Target aria-hidden className="size-4 text-primary" />
            Reserva de emergência
          </CardTitle>
          <CardDescription>Para chegar lá, guarde {formatCents(45000)} por mês.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          <Progress value={62} aria-label="Progresso da meta: 62%" />
          <p className="money text-sm text-muted-foreground">
            {formatCents(620000)} de {formatCents(1000000)}
          </p>
        </CardContent>
      </Card>

      <EmptyState
        icon={PiggyBank}
        title="Nenhuma meta ainda"
        description="Crie uma meta e acompanhe seu progresso."
        action={<Button>Criar meta</Button>}
      />

      <div className="flex items-center gap-4">
        <LogoMark className="size-16" />
        <LogoMark className="size-10" />
        <LogoMark className="size-6" />
      </div>
    </section>
  )
}

/** Living style guide. Available only in development. */
export default function DesignPage() {
  if (process.env.NODE_ENV === "production") notFound()

  return (
    <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 md:px-6">
      <header className="space-y-1">
        <h1 className="text-3xl">Design system</h1>
        <p className="text-muted-foreground">
          Paleta, tipografia e componentes do Meu Saldo nos dois temas. Página disponível apenas em
          desenvolvimento.
        </p>
      </header>
      <div className="grid gap-6 xl:grid-cols-2">
        <Showcase theme="light" />
        <Showcase theme="dark" />
      </div>
    </main>
  )
}
