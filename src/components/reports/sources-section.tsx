import { ChevronRight } from "lucide-react"
import Link from "next/link"
import { IconChip } from "@/components/shared/icon-chip"
import { formatShortDate } from "@/lib/dates"
import { formatCents } from "@/lib/money"
import { cn } from "@/lib/utils"
import type { Report } from "@/server/reports/report"
import type { ReportSource } from "@/server/reports/sources"
import { Change, Empty, Section, SegmentedBar, Sparkline } from "./parts"

const percent = (value: number, digits = 0) =>
  `${value.toLocaleString("pt-BR", { maximumFractionDigits: digits })}%`

const MAX_CATEGORIES = 6

/** What was bought with it: top-level categories, the long tail folded into "Outras". */
function SpentOn({ source }: { source: ReportSource }) {
  const fits = source.categories.length <= MAX_CATEGORIES
  const top = source.categories.slice(0, fits ? MAX_CATEGORIES : MAX_CATEGORIES - 1)
  const rest = source.categories.slice(top.length)
  const rows = top.map((c) => ({ id: c.id, name: c.name, cents: c.totalCents, share: c.share }))
  if (rest.length > 0) {
    rows.push({
      id: "outras",
      name: `Outras (${rest.length})`,
      cents: rest.reduce((a, c) => a + c.totalCents, 0n),
      share: rest.reduce((a, c) => a + c.share, 0),
    })
  }
  return (
    <div className="min-w-0 space-y-2">
      <h3 className="text-xs font-medium text-muted-foreground">Com o que foi gasto</h3>
      <ul className="space-y-2">
        {rows.map((c) => (
          <li key={c.id} className="space-y-1 text-sm">
            <span className="flex items-baseline justify-between gap-2">
              <span className="truncate">{c.name}</span>
              <span className="shrink-0">
                <span className="money font-medium">{formatCents(c.cents)}</span>{" "}
                <span className="text-xs text-muted-foreground">{percent(c.share)}</span>
              </span>
            </span>
            <span aria-hidden className="block h-1.5 rounded-full bg-muted">
              <span
                className="block h-1.5 rounded-full bg-chart-expense"
                style={{ width: `${Math.min(100, c.share)}%` }}
              />
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Biggest({ source }: { source: ReportSource }) {
  return (
    <div className="min-w-0 space-y-2">
      <h3 className="text-xs font-medium text-muted-foreground">Maiores gastos</h3>
      <ul className="space-y-1.5">
        {source.topExpenses.map((t) => (
          <li key={t.id} className="flex items-baseline justify-between gap-2 text-sm">
            <span className="min-w-0 truncate">
              {t.description || t.categoryName}
              {t.installmentTotal && t.installmentTotal > 1
                ? ` (${t.installmentNumber}/${t.installmentTotal})`
                : ""}
              <span className="text-xs text-muted-foreground"> · {formatShortDate(t.date)}</span>
            </span>
            <span className="shrink-0 money font-medium">{formatCents(t.amountCents)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** The account's own little statement: spending is only part of what moves the balance. */
function Movement({ source }: { source: ReportSource }) {
  const m = source.movement
  if (!m) return null
  const lines = [
    { label: "Receitas", cents: m.income },
    { label: "Transferências recebidas", cents: m.transfersIn },
    { label: "Gastos", cents: -source.totalCents },
    { label: "Faturas de cartão pagas", cents: -m.invoicePayments },
    { label: "Transferências enviadas", cents: -m.transfersOut },
  ].filter((l) => l.cents !== 0n)
  return (
    <div className="min-w-0 space-y-2">
      <h3 className="text-xs font-medium text-muted-foreground">Entradas e saídas da conta</h3>
      <dl className="space-y-1 text-sm">
        {lines.map((l) => (
          <div key={l.label} className="flex justify-between gap-2">
            <dt className="text-muted-foreground">{l.label}</dt>
            <dd className="money">
              {l.cents > 0n ? "+ " : ""}
              {formatCents(l.cents)}
            </dd>
          </div>
        ))}
        <div className="flex justify-between gap-2 border-t pt-1 font-medium">
          <dt>Diferença no período</dt>
          <dd className={cn("money", m.net > 0n && "text-positive", m.net < 0n && "text-negative")}>
            {m.net > 0n ? "+ " : ""}
            {formatCents(m.net)}
          </dd>
        </div>
      </dl>
    </div>
  )
}

/** "12 lançamentos, em média R$ 80 cada · R$ 300 em parcelas". */
function Facts({ source }: { source: ReportSource }) {
  const facts: React.ReactNode[] = [
    source.count === 1 ? (
      "1 lançamento"
    ) : (
      <>
        {source.count} lançamentos, em média{" "}
        <span className="money">{formatCents(source.averageCents)}</span> cada
      </>
    ),
  ]
  if (source.installmentsCents > 0n) {
    facts.push(
      <>
        <span className="money">{formatCents(source.installmentsCents)}</span> em parcelas
      </>,
    )
  }
  // A card's purchases are settled by paying the invoice, so "not paid" only fits accounts.
  if (source.kind === "account" && source.pendingCents > 0n) {
    facts.push(
      <>
        <span className="money">{formatCents(source.pendingCents)}</span> ainda não pagos
      </>,
    )
  }
  return (
    <p className="text-sm text-muted-foreground">
      {facts.map((f, i) => (
        <span key={i}>
          {i > 0 ? " · " : ""}
          {f}
        </span>
      ))}
    </p>
  )
}

const GRID = "sm:grid-cols-[minmax(0,1fr)_7rem_3.5rem_4rem_4.5rem]"

function SourceRow({
  source,
  href,
  linkLabel,
}: {
  source: ReportSource
  href: string
  linkLabel: string
}) {
  return (
    <details className="group">
      <summary className="cursor-pointer list-none rounded-lg hover:bg-accent/60 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none [&::-webkit-details-marker]:hidden">
        <span
          className={cn(
            "grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 py-2.5 text-sm",
            GRID,
          )}
        >
          <span className="flex min-w-0 items-center gap-2">
            <IconChip icon={source.icon} color={source.color} size="sm" />
            <span className="min-w-0">
              <span className="block truncate font-medium">{source.name}</span>
              {source.kindLabel === source.name ? null : (
                <span className="block truncate text-xs text-muted-foreground">
                  {source.kindLabel}
                </span>
              )}
            </span>
            <ChevronRight
              aria-hidden
              className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90"
            />
          </span>
          <span className="text-right money font-medium">{formatCents(source.totalCents)}</span>
          <span className="col-start-1 pl-10 text-xs text-muted-foreground sm:col-start-auto sm:pl-0 sm:text-right sm:text-sm">
            {percent(source.share, 1)}
            <span className="sm:hidden"> do total</span>
          </span>
          <span className="text-right">
            {source.totalCents === 0n && source.previousCents === 0n ? (
              <span className="text-xs text-muted-foreground">—</span>
            ) : (
              <Change value={source.change} />
            )}
          </span>
          <span className="hidden justify-end sm:flex">
            <Sparkline values={source.sparkline} label={`Últimos 6 meses de ${source.name}`} />
          </span>
        </span>
      </summary>
      <div className="mb-3 space-y-4 rounded-lg border bg-muted/30 p-3 sm:ml-10">
        {source.totalCents > 0n ? <Facts source={source} /> : null}
        <div className="grid gap-x-8 gap-y-5 md:grid-cols-2">
          {source.totalCents > 0n ? <SpentOn source={source} /> : null}
          <div className="min-w-0 space-y-5">
            {source.topExpenses.length > 0 ? <Biggest source={source} /> : null}
            <Movement source={source} />
          </div>
        </div>
        {source.totalCents === 0n && !source.movement ? (
          <p className="text-sm text-muted-foreground">Nenhum gasto neste período.</p>
        ) : null}
        <Link
          href={href as never}
          className="inline-flex min-h-10 items-center text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          {linkLabel}
          <span className="sr-only"> de {source.name}</span>
        </Link>
      </div>
    </details>
  )
}

/** Spending by account and credit card, each one with what it was spent on. */
export function SourcesSection({ report }: { report: Report }) {
  const { rows, split } = report.sources
  if (rows.length === 0) return null
  const range =
    report.period.kind === "month"
      ? `mes=${report.period.month}`
      : `de=${report.from}&ate=${report.to}`
  const hasCards = rows.some((r) => r.kind === "card")
  const href = (s: ReportSource) => {
    if (s.kind === "account") return `/transacoes?${range}&conta=${s.id}`
    // The invoice is the exact list behind a card's monthly total (the transactions page goes by
    // purchase date, so it would show other purchases).
    return report.period.kind === "month"
      ? `/cartoes/${s.id}?fatura=${report.period.month}`
      : `/cartoes/${s.id}`
  }
  return (
    <Section
      id="rel-origens"
      title="Gastos por conta e cartão"
      description={`${
        hasCards ? "Compras no cartão entram no mês em que a fatura vence. " : ""
      }Toque numa conta ou cartão para ver com o que foi gasto.`}
    >
      {split.cards > 0n && split.accounts > 0n ? (
        <SegmentedBar
          label="Gastos por forma de pagamento"
          parts={[
            {
              key: "cards",
              name: "No cartão de crédito",
              cents: split.cards,
              color: "var(--chart-violet)",
              text: "#fff",
            },
            {
              key: "accounts",
              name: "Direto das contas",
              cents: split.accounts,
              color: "var(--chart-expense)",
              text: "#fff",
            },
          ]}
        />
      ) : null}
      {report.summary.expense === 0n ? <Empty>Nenhuma despesa no período.</Empty> : null}
      <div>
        <div
          aria-hidden
          className={cn(
            "hidden gap-2 border-b pb-2 text-xs font-medium text-muted-foreground sm:grid",
            GRID,
          )}
        >
          <span>Conta ou cartão</span>
          <span className="text-right">Gasto</span>
          <span className="text-right">%</span>
          <span className="text-right">Variação</span>
          <span className="text-right">6 meses</span>
        </div>
        <ul className="divide-y">
          {rows.map((s) => (
            <li key={s.id}>
              <SourceRow
                source={s}
                href={href(s)}
                linkLabel={
                  s.kind === "account"
                    ? "Ver lançamentos"
                    : report.period.kind === "month"
                      ? "Ver fatura"
                      : "Ver faturas"
                }
              />
            </li>
          ))}
        </ul>
      </div>
    </Section>
  )
}
