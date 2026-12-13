import type { Metadata } from "next"
import { QuickAddButton } from "@/components/forms/quick-add"
import { PageHeader } from "@/components/shared/page-header"
import { TransactionsView } from "@/components/transactions/transactions-view"
import { todayInTimeZone } from "@/lib/dates"
import { parseTransactionFilters, serializeTransactionFilters } from "@/lib/transaction-filters"
import { requireSession } from "@/server/auth/session"
import { listAccounts } from "@/server/data/accounts"
import { listCategories } from "@/server/data/categories"
import { listCreditCards } from "@/server/data/credit-cards"
import { getPreferences } from "@/server/data/preferences"
import { syncRecurrences } from "@/server/data/recurrences"
import { getTransactionTotals, listTransactions } from "@/server/data/transactions"

export const metadata: Metadata = { title: "Transações" }

export default async function TransacoesPage({ searchParams }: PageProps<"/transacoes">) {
  const { user } = await requireSession()
  const [prefs, params] = await Promise.all([getPreferences(user.id), searchParams])
  const today = todayInTimeZone(prefs.timezone)
  // Recurring occurrences due today appear even before the daily cron runs.
  await syncRecurrences(user.id, today)
  const filters = parseTransactionFilters(params, today)
  const [page, totals, accounts, cards, categories] = await Promise.all([
    listTransactions(user.id, filters),
    getTransactionTotals(user.id, filters),
    listAccounts(user.id, { includeArchived: true }),
    listCreditCards(user.id, { includeArchived: true }),
    listCategories(user.id, { includeArchived: true }),
  ])

  // Parents followed by their subcategories, for the filter list.
  const ordered = categories
    .filter((c) => !c.parentId)
    .flatMap((p) => [p, ...categories.filter((c) => c.parentId === p.id)])

  return (
    <div className="space-y-6">
      <PageHeader
        title="Transações"
        description="Tudo o que entrou e saiu, organizado por dia."
        actions={<QuickAddButton className="hidden md:inline-flex" />}
      />
      <TransactionsView
        key={serializeTransactionFilters(filters, today)}
        today={today}
        filters={filters}
        params={params}
        initial={page}
        totals={totals}
        accounts={accounts.map((a) => ({
          id: a.id,
          name: a.archivedAt ? `${a.name} (arquivada)` : a.name,
        }))}
        cards={cards.map((c) => ({
          id: c.id,
          name: c.archivedAt ? `${c.name} (arquivado)` : c.name,
        }))}
        categories={ordered.map((c) => ({
          id: c.id,
          name: c.archivedAt ? `${c.name} (arquivada)` : c.name,
          parentId: c.parentId,
          kind: c.kind,
        }))}
      />
    </div>
  )
}
