import { AlertTriangle, ArrowDownRight, ArrowUpRight, CreditCard, Plus } from "lucide-react"
import { formatCents } from "@/lib/money"
import { cn } from "@/lib/utils"

/**
 * Illustrations of the app for the landing (spec 9: screenshots/mockups). Built with the real
 * design tokens instead of images, so they follow the theme, stay sharp and cost no download.
 * Each one is a single labelled image for screen readers; the numbers are examples.
 */

const money = (cents: number) => formatCents(cents)

function Bar({ value, tone }: { value: number; tone: "ok" | "warn" | "over" }) {
  return (
    <span className="block h-2 overflow-hidden rounded-full bg-muted">
      <span
        className={cn(
          "block h-full rounded-full",
          tone === "ok" && "bg-primary",
          tone === "warn" && "bg-warning",
          tone === "over" && "bg-negative",
        )}
        style={{ width: `${Math.min(value, 100)}%` }}
      />
    </span>
  )
}

export function PhoneMockup({ className }: { className?: string }) {
  return (
    <div
      role="img"
      aria-label="Tela inicial do Meu Saldo no celular: saldo das contas, receitas e despesas do mês, orçamentos e próximas contas"
      className={cn(
        "relative mx-auto w-[18.5rem] rounded-[2.75rem] border-[10px] border-foreground/85 bg-background shadow-lifted",
        className,
      )}
    >
      <span className="absolute top-2 left-1/2 h-5 w-24 -translate-x-1/2 rounded-full bg-foreground/85" />
      <div className="space-y-3 px-4 pt-10 pb-20 text-[13px]">
        <p className="text-base font-semibold">Boa tarde, Júlia!</p>
        <div className="rounded-xl bg-primary p-4 text-primary-foreground">
          <p className="text-xs">Saldo em contas</p>
          <p className="money text-2xl font-bold">{money(421840)}</p>
          <div className="mt-3 flex justify-between text-xs">
            <span className="flex items-center gap-1">
              <ArrowUpRight className="size-3.5" /> {money(650000)}
            </span>
            <span className="flex items-center gap-1">
              <ArrowDownRight className="size-3.5" /> {money(392215)}
            </span>
          </div>
        </div>
        <div className="space-y-2.5 rounded-xl border bg-card p-3">
          <p className="font-semibold">Orçamentos de dezembro</p>
          {(
            [
              ["Mercado", 72, "ok", "R$ 25/dia"],
              ["Transporte", 45, "ok", "R$ 18/dia"],
              ["Lazer", 92, "warn", "quase no limite"],
            ] as const
          ).map(([name, pct, tone, hint]) => (
            <div key={name} className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="font-medium">{name}</span>
                <span className="text-muted-foreground">{hint}</span>
              </div>
              <Bar value={pct} tone={tone} />
            </div>
          ))}
        </div>
        <div className="space-y-2 rounded-xl border bg-card p-3">
          <p className="font-semibold">Próximas contas</p>
          {(
            [
              ["Fatura Nubank", "dia 10", 184390],
              ["Internet", "dia 15", 9990],
            ] as const
          ).map(([name, due, cents]) => (
            <div key={name} className="flex items-center justify-between text-xs">
              <span>
                <span className="block font-medium">{name}</span>
                <span className="text-muted-foreground">{due}</span>
              </span>
              <span className="money font-semibold">{money(cents)}</span>
            </div>
          ))}
        </div>
        <span className="absolute right-6 bottom-6 flex size-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lifted">
          <Plus className="size-6" />
        </span>
      </div>
    </div>
  )
}

function MockCard({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div
      role="img"
      aria-label={label}
      className="space-y-3 rounded-xl border bg-card p-4 text-sm shadow-soft"
    >
      {children}
    </div>
  )
}

export function InvoiceMockup() {
  return (
    <MockCard label="Fatura do cartão: valor da fatura aberta, vencimento, limite disponível e uma compra parcelada">
      <div className="flex items-center gap-3">
        <span className="flex size-9 items-center justify-center rounded-lg bg-cat-6 text-white">
          <CreditCard className="size-4.5" />
        </span>
        <div>
          <p className="font-semibold">Nubank</p>
          <p className="text-xs text-muted-foreground">Fatura de janeiro · vence dia 10</p>
        </div>
      </div>
      <p className="money text-2xl font-bold">{money(184390)}</p>
      <div className="space-y-1">
        <Bar value={46} tone="ok" />
        <p className="text-xs text-muted-foreground">
          Limite disponível:{" "}
          <span className="money font-medium text-foreground">{money(215610)}</span>
        </p>
      </div>
      <div className="flex justify-between rounded-lg bg-muted px-3 py-2 text-xs">
        <span>Geladeira · parcela 3/10</span>
        <span className="money font-medium">{money(42990)}</span>
      </div>
    </MockCard>
  )
}

export function BudgetMockup() {
  return (
    <MockCard label="Orçamento do mês: quanto ainda dá para gastar por dia e um alerta de categoria perto do limite">
      <p className="font-semibold">Ainda dá para gastar</p>
      <p className="money text-2xl font-bold">
        {money(4730)}
        <span className="text-sm font-medium text-muted-foreground"> por dia</span>
      </p>
      <Bar value={64} tone="ok" />
      <p className="flex items-start gap-2 rounded-lg bg-warning/15 px-3 py-2 text-xs">
        <AlertTriangle className="mt-px size-3.5 shrink-0" />
        Você já usou 92% do orçamento de Lazer.
      </p>
    </MockCard>
  )
}

const DONUT = [
  { name: "Moradia", pct: 38, cat: 1 },
  { name: "Mercado", pct: 24, cat: 2 },
  { name: "Transporte", pct: 16, cat: 3 },
  { name: "Outros", pct: 22, cat: 4 },
] as const

/** r = 15.915 gives a circumference of 100, so dash lengths are percentages. Starts at 12 o'clock. */
const DONUT_R = 15.915
const DONUT_ARCS = DONUT.map((d, i) => ({
  ...d,
  offset: 25 - DONUT.slice(0, i).reduce((sum, x) => sum + x.pct, 0),
}))

export function ReportMockup() {
  return (
    <MockCard label="Relatório: gastos por categoria em um gráfico de rosca, com Moradia 38%, Mercado 24%, Transporte 16% e Outros 22%">
      <p className="font-semibold">Para onde foi o dinheiro</p>
      <div className="flex items-center gap-4">
        <svg viewBox="0 0 42 42" className="size-24 shrink-0">
          {DONUT_ARCS.map((d) => (
            <circle
              key={d.name}
              cx="21"
              cy="21"
              r={DONUT_R}
              fill="none"
              stroke={`var(--cat-${d.cat})`}
              strokeWidth="6"
              // 1-unit surface gap between slices.
              strokeDasharray={`${d.pct - 1} ${100 - d.pct + 1}`}
              strokeDashoffset={d.offset}
            />
          ))}
        </svg>
        <ul className="space-y-1.5 text-xs">
          {DONUT.map((d) => (
            <li key={d.name} className="flex items-center gap-2">
              <span
                className="size-2.5 rounded-full"
                style={{ background: `var(--cat-${d.cat})` }}
              />
              <span className="flex-1">{d.name}</span>
              <span className="font-medium">{d.pct}%</span>
            </li>
          ))}
        </ul>
      </div>
    </MockCard>
  )
}
