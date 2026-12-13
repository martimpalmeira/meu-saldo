import { ArrowDownRight, ArrowUpRight, CalendarClock, Scale, Sprout, Wallet } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { QuickAddButton } from "@/components/forms/quick-add"
import { ComingSoon } from "@/components/shared/coming-soon"
import { EmptyState } from "@/components/shared/empty-state"
import { PageHeader } from "@/components/shared/page-header"
import { StatCard } from "@/components/shared/stat-card"
import { TransactionRow } from "@/components/transactions/transaction-row"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { formatMonthLabel, monthBounds, monthOf, todayInTimeZone } from "@/lib/dates"
import { EMPTY_FILTERS } from "@/lib/transaction-filters"
import { requireSession } from "@/server/auth/session"
import { getPreferences } from "@/server/data/preferences"
import { syncRecurrences } from "@/server/data/recurrences"
import { getBalanceTotals, getPeriodSummary, listTransactions } from "@/server/data/transactions"

export const metadata: Metadata = { title: "Início" }

export default async function InicioPage() {
  const { user } = await requireSession()
  const prefs = await getPreferences(user.id)
  const today = todayInTimeZone(prefs.timezone)
  // Recurring occurrences due today appear even before the daily cron runs.
  await syncRecurrences(user.id, today)
  const month = monthOf(today)
  const { start, end } = monthBounds(month)
  const [balance, summary, recent] = await Promise.all([
    getBalanceTotals(user.id, end),
    getPeriodSummary(user.id, start, end),
    listTransactions(user.id, { ...EMPTY_FILTERS(today), period: { kind: "all" } }, { limit: 5 }),
  ])
  const firstName = user.name.trim().split(/\s+/)[0] ?? ""

  return (
    <div className="space-y-6">
      <PageHeader
        title={firstName ? `Olá, ${firstName}!` : "Olá!"}
        description={`Este é o resumo de ${formatMonthLabel(month)}.`}
        actions={<ComingSoon phase="Fase 7" />}
      />
      <section
        aria-label="Resumo do mês"
        className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-5"
      >
        <StatCard
          label="Saldo total"
          cents={balance.current}
          icon={Wallet}
          className="col-span-2 lg:col-span-1"
        />
        <StatCard
          label="Receitas do mês"
          cents={summary.income}
          icon={ArrowUpRight}
          tone="positive"
        />
        <StatCard
          label="Despesas do mês"
          cents={summary.expense}
          icon={ArrowDownRight}
          tone="negative"
        />
        <StatCard label="Resultado do mês" cents={summary.result} icon={Scale} />
        <StatCard
          label="Saldo previsto"
          cents={balance.projected}
          icon={CalendarClock}
          tone="highlight"
          hint="No fim do mês, com o que está pendente"
        />
      </section>

      {recent.items.length === 0 ? (
        <EmptyState
          icon={Sprout}
          title="Vamos começar?"
          description="Registre seu primeiro gasto ou receita. No celular, toque no botão + lá embaixo; no computador, aperte N."
          action={<QuickAddButton>Registrar agora</QuickAddButton>}
        />
      ) : (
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
      )}
    </div>
  )
}
