import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CalendarClock,
  Lightbulb,
  PartyPopper,
  Scale,
  Sprout,
  Target,
  Wallet,
} from "lucide-react"
import Link from "next/link"
import { CategoryDonut, type DonutSlice } from "@/components/charts/lazy"
import { QuickAddButton } from "@/components/forms/quick-add"
import { ProgressRing } from "@/components/goals/progress-ring"
import { EmptyState } from "@/components/shared/empty-state"
import { IconChip } from "@/components/shared/icon-chip"
import { StatCard } from "@/components/shared/stat-card"
import { TransactionRow } from "@/components/transactions/transaction-row"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { Skeleton } from "@/components/ui/skeleton"
import { budgetLevel } from "@/lib/budgets"
import {
  dayMonthLabel,
  formatDayLabel,
  type IsoDate,
  type IsoMonth,
  monthBounds,
} from "@/lib/dates"
import { goalPercent } from "@/lib/goals"
import { invoiceLabel } from "@/lib/invoice"
import { formatCents } from "@/lib/money"
import { EMPTY_FILTERS } from "@/lib/transaction-filters"
import { cn } from "@/lib/utils"
import { getBudgetMonth } from "@/server/data/budgets"
import { cachedCardOverviews, getUpcomingBills } from "@/server/data/dashboard"
import { listGoals } from "@/server/data/goals"
import { getBalanceTotals, listTransactions } from "@/server/data/transactions"
import type { Insight } from "@/server/insights"
import { getReport, percentChange } from "@/server/reports/report"

type Props = { userId: string; month: IsoMonth; today: IsoDate }

function SectionCard({
  title,
  href,
  linkLabel,
  children,
  className,
}: {
  title: string
  href?: string
  linkLabel?: string
  children: React.ReactNode
  className?: string
}) {
  const id = `sec-${title.toLowerCase().replace(/[^a-z]+/g, "-")}`
  return (
    <Card aria-labelledby={id} className={cn("gap-3 px-4 py-4", className)} role="region">
      <div className="flex items-center justify-between gap-2">
        <h2 id={id} className="font-semibold">
          {title}
        </h2>
        {href ? (
          <Button asChild variant="link" className="h-auto px-0">
            <Link href={href as never}>{linkLabel ?? "Ver tudo"}</Link>
          </Button>
        ) : null}
      </div>
      {children}
    </Card>
  )
}

export function SectionSkeleton({ className, lines = 3 }: { className?: string; lines?: number }) {
  return (
    <Card className={cn("gap-3 px-4 py-4", className)} aria-busy="true" aria-label="Carregando">
      <Skeleton className="h-5 w-32" />
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton key={i} className="h-10 w-full" />
      ))}
    </Card>
  )
}

export function SummarySkeleton() {
  return (
    <div
      className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-5"
      aria-busy="true"
      aria-label="Carregando resumo"
    >
      {Array.from({ length: 5 }, (_, i) => (
        <Skeleton
          key={i}
          className={cn("h-32 rounded-xl", i === 0 && "col-span-2 lg:col-span-1")}
        />
      ))}
    </div>
  )
}

/** The five cards of spec 7.3, with the variation against the previous month. */
export async function SummarySection({ userId, month, today }: Props) {
  const { end } = monthBounds(month)
  const [balance, report] = await Promise.all([
    getBalanceTotals(userId, end < today ? today : end),
    getReport(userId, { kind: "month", month }, today),
  ])
  const s = report.summary
  const vs = "vs mês anterior"
  return (
    <section
      aria-label="Resumo do mês"
      className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-5"
    >
      <StatCard
        label="Saldo total"
        cents={balance.current}
        icon={Wallet}
        className="col-span-2 lg:col-span-1"
        hint="Hoje, nas contas que somam no total"
      />
      <StatCard
        label="Receitas do mês"
        cents={s.income}
        icon={ArrowUpRight}
        tone="positive"
        delta={{ percent: percentChange(s.income, s.previous.income), goodWhenUp: true, label: vs }}
      />
      <StatCard
        label="Despesas do mês"
        cents={s.expense}
        icon={ArrowDownRight}
        tone="negative"
        delta={{
          percent: percentChange(s.expense, s.previous.expense),
          goodWhenUp: false,
          label: vs,
        }}
      />
      <StatCard
        label="Resultado do mês"
        cents={s.result}
        icon={Scale}
        delta={{ percent: percentChange(s.result, s.previous.result), goodWhenUp: true, label: vs }}
      />
      <StatCard
        label="Saldo previsto"
        cents={balance.projected}
        icon={CalendarClock}
        tone="highlight"
        hint="No fim do mês, com o que está pendente"
      />
    </section>
  )
}

/** Expenses by category: top 5 + "Outras", each linking to the filtered list. */
export async function CategoriesSection({ userId, month, today }: Props) {
  const report = await getReport(userId, { kind: "month", month }, today)
  const link = (categoryId?: string) =>
    `/transacoes?mes=${month}&tipo=despesa${categoryId ? `&categoria=${categoryId}` : ""}`
  const top = report.categories.slice(0, 5)
  const rest = report.categories.slice(5)
  const slices: DonutSlice[] = top.map((c) => ({
    id: c.id,
    name: c.name,
    color: c.color,
    cents: Number(c.totalCents),
    share: c.share,
    href: link(c.id),
  }))
  if (rest.length > 0) {
    const restCents = rest.reduce((a, c) => a + c.totalCents, 0n)
    slices.push({
      id: "outras",
      name: `Outras (${rest.length})`,
      color: 12,
      cents: Number(restCents),
      share: rest.reduce((a, c) => a + c.share, 0),
      href: link(),
    })
  }
  return (
    <SectionCard
      title="Despesas por categoria"
      href={`/relatorios?mes=${month}`}
      linkLabel="Ver relatório"
    >
      {slices.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">Nenhuma despesa neste mês.</p>
      ) : (
        <CategoryDonut slices={slices} totalCents={Number(report.summary.expense)} />
      )}
    </SectionCard>
  )
}

const INSIGHT_STYLE = {
  positive: { icon: PartyPopper, tone: "bg-positive/12 text-positive", label: "Boa notícia" },
  attention: { icon: AlertTriangle, tone: "bg-warning/15 text-warning", label: "Atenção" },
  tip: { icon: Lightbulb, tone: "bg-highlight/25 text-foreground", label: "Dica" },
} as const

export function InsightList({ insights }: { insights: Insight[] }) {
  return (
    <ul className="space-y-2">
      {insights.map((i) => {
        const style = INSIGHT_STYLE[i.kind]
        const body = (
          <>
            <span
              aria-hidden
              className={cn(
                "flex size-8 shrink-0 items-center justify-center rounded-lg",
                style.tone,
              )}
            >
              <style.icon className="size-4" />
            </span>
            <span className="min-w-0 flex-1 text-sm">
              <span className="sr-only">{style.label}: </span>
              {i.text}
            </span>
          </>
        )
        return (
          <li key={i.id}>
            {i.href ? (
              <Link
                href={i.href as never}
                className="flex items-start gap-3 rounded-lg p-2 transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                {body}
              </Link>
            ) : (
              <div className="flex items-start gap-3 p-2">{body}</div>
            )}
          </li>
        )
      })}
    </ul>
  )
}

export async function InsightsSection({ userId, month, today }: Props) {
  const report = await getReport(userId, { kind: "month", month }, today)
  if (report.insights.length === 0) return null
  return (
    <SectionCard title="Para você" href={`/relatorios?mes=${month}`} linkLabel="Mais no relatório">
      <InsightList insights={report.insights.slice(0, 3)} />
    </SectionCard>
  )
}

const LEVEL_BAR = {
  ok: "[&>div]:bg-positive",
  warning: "[&>div]:bg-warning",
  over: "[&>div]:bg-negative",
} as const

/** Budgets closest to their limit. */
export async function BudgetsSection({ userId, month, today }: Props) {
  const data = await getBudgetMonth(userId, month, today)
  const items = data.items
    .filter((i) => i.budgetCents !== null)
    .sort((a, b) => (b.percent ?? 0) - (a.percent ?? 0))
    .slice(0, 4)
  return (
    <SectionCard title="Orçamentos" href={`/orcamentos?mes=${month}`}>
      {items.length === 0 ? (
        <div className="space-y-2 py-2 text-sm text-muted-foreground">
          <p>Defina quanto quer gastar por categoria e acompanhe aqui.</p>
          <Button asChild variant="outline">
            <Link href="/orcamentos">Criar orçamento</Link>
          </Button>
        </div>
      ) : (
        <ul className="space-y-3">
          {items.map((item) => {
            const level = budgetLevel(item.spentCents, item.budgetCents!)
            return (
              <li key={item.categoryId} className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="truncate font-medium">{item.name}</span>
                  <span className="text-muted-foreground">
                    <span className="money text-foreground">{formatCents(item.spentCents)}</span> de{" "}
                    <span className="money">{formatCents(item.budgetCents!)}</span>
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Progress
                    value={Math.min(100, item.percent ?? 0)}
                    aria-label={`Orçamento de ${item.name}`}
                    aria-valuetext={`${item.percent}% usado`}
                    className={cn("h-2 flex-1", LEVEL_BAR[level])}
                  />
                  <span
                    className={cn(
                      "w-11 text-right text-xs font-medium tabular-nums",
                      level === "over" && "text-negative",
                      level === "warning" && "text-warning",
                    )}
                  >
                    {item.percent}%
                  </span>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </SectionCard>
  )
}

/** Bills and income due in the next 15 days (pending, recurring and invoices). */
export async function UpcomingSection({ userId, today }: Props) {
  const bills = await getUpcomingBills(userId, today, 15)
  return (
    <SectionCard title="Próximas contas" href="/recorrentes" linkLabel="Recorrentes">
      {bills.length === 0 ? (
        <p className="py-3 text-sm text-muted-foreground">
          Nada para pagar ou receber nos próximos 15 dias.
        </p>
      ) : (
        <ul className="divide-y">
          {bills.map((b) => (
            <li key={b.key}>
              <Link
                href={b.href as never}
                className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                <IconChip icon={b.icon} color={b.color} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{b.description}</span>
                  <span
                    className={cn(
                      "block text-xs",
                      b.overdue ? "font-medium text-negative" : "text-muted-foreground",
                    )}
                  >
                    {b.overdue
                      ? `Atrasado desde ${dayMonthLabel(b.date)}`
                      : formatDayLabel(b.date, today)}
                    {b.kind === "recurrence" ? " · recorrente" : ""}
                  </span>
                </span>
                <span
                  className={cn(
                    "money text-sm font-semibold whitespace-nowrap",
                    b.type === "income" && "text-positive",
                  )}
                >
                  {b.type === "income" ? "+ " : ""}
                  {formatCents(b.amountCents)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  )
}

/** Open invoices with the limit still available. */
export async function CardsSection({ userId, today }: Props) {
  const cards = await cachedCardOverviews(userId, today)
  if (cards.length === 0) return null
  return (
    <SectionCard title="Faturas abertas" href="/cartoes" linkLabel="Cartões">
      <ul className="space-y-3">
        {cards.map(({ card, current, availableCents }) => (
          <li key={card.id}>
            <Link
              href={`/cartoes/${card.id}`}
              className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-1.5 transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              <IconChip icon={card.icon} color={card.color} size="sm" />
              <span className="min-w-0 flex-1 space-y-0.5">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-sm font-medium">{card.name}</span>
                  <span className="money text-sm font-semibold whitespace-nowrap">
                    {formatCents(current.totalCents)}
                  </span>
                </span>
                <span className="flex flex-wrap justify-between gap-x-2 text-xs text-muted-foreground">
                  <span>
                    {invoiceLabel(current.referenceMonth)}, vence {dayMonthLabel(current.dueDate)}
                  </span>
                  <span className={cn(availableCents < 0n && "text-negative")}>
                    Disponível <span className="money">{formatCents(availableCents)}</span>
                  </span>
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </SectionCard>
  )
}

/** The three main goals: active ones, the closest to the end first. */
export async function GoalsSection({ userId, today }: Props) {
  const goals = (await listGoals(userId, today))
    .filter((g) => g.status === "active")
    .sort(
      (a, b) => goalPercent(b.savedCents, b.targetCents) - goalPercent(a.savedCents, a.targetCents),
    )
    .slice(0, 3)
  return (
    <SectionCard title="Metas" href="/metas">
      {goals.length === 0 ? (
        <div className="space-y-2 py-2 text-sm text-muted-foreground">
          <p>Junte dinheiro para algo que importa, um passo de cada vez.</p>
          <Button asChild variant="outline">
            <Link href="/metas">
              <Target aria-hidden data-icon="inline-start" />
              Criar meta
            </Link>
          </Button>
        </div>
      ) : (
        <ul className="space-y-3">
          {goals.map((g) => {
            const percent = goalPercent(g.savedCents, g.targetCents)
            return (
              <li key={g.id} className="flex items-center gap-3">
                <ProgressRing
                  percent={percent}
                  color={g.color}
                  size={52}
                  label={`${percent}% da meta ${g.name}`}
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{g.name}</p>
                  <p className="text-xs text-muted-foreground">
                    <span className="money text-foreground">{formatCents(g.savedCents)}</span> de{" "}
                    <span className="money">{formatCents(g.targetCents)}</span>
                  </p>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </SectionCard>
  )
}

export async function RecentSection({ userId, today }: Props) {
  const recent = await listTransactions(
    userId,
    { ...EMPTY_FILTERS(today), period: { kind: "range", from: null, to: today } },
    { limit: 5 },
  )
  if (recent.items.length === 0) {
    return (
      <EmptyState
        icon={Sprout}
        title="Vamos começar?"
        description="Registre seu primeiro gasto ou receita. No celular, toque no botão + lá embaixo; no computador, aperte N."
        action={<QuickAddButton>Registrar agora</QuickAddButton>}
      />
    )
  }
  return (
    <section aria-labelledby="recentes" className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h2 id="recentes" className="text-lg font-semibold">
          Últimas transações
        </h2>
        <Button asChild variant="link" className="px-0">
          <Link href="/transacoes">Ver todas</Link>
        </Button>
      </div>
      <Card className="gap-0 divide-y overflow-hidden py-0">
        {recent.items.map((item) => (
          <TransactionRow key={item.id} item={item} />
        ))}
      </Card>
    </section>
  )
}
