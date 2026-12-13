import type { Metadata } from "next"
import { RecurrencesView } from "@/components/recurrences/recurrences-view"
import { PageHeader } from "@/components/shared/page-header"
import { todayInTimeZone } from "@/lib/dates"
import { requireSession } from "@/server/auth/session"
import { listAccounts } from "@/server/data/accounts"
import { listCategories } from "@/server/data/categories"
import { listCreditCards } from "@/server/data/credit-cards"
import { getPreferences } from "@/server/data/preferences"
import { listRecurrences, syncRecurrences } from "@/server/data/recurrences"

export const metadata: Metadata = { title: "Recorrentes" }

export default async function RecorrentesPage() {
  const { user } = await requireSession()
  const prefs = await getPreferences(user.id)
  const today = todayInTimeZone(prefs.timezone)
  await syncRecurrences(user.id, today)
  const [data, accounts, cards, categories] = await Promise.all([
    listRecurrences(user.id, today),
    listAccounts(user.id, { includeArchived: true }),
    listCreditCards(user.id, { includeArchived: true }),
    listCategories(user.id, { includeArchived: true }),
  ])
  const ordered = categories
    .filter((c) => !c.parentId)
    .flatMap((p) => [p, ...categories.filter((c) => c.parentId === p.id)])

  return (
    <div className="space-y-6">
      <PageHeader
        title="Recorrentes"
        description="Contas fixas e lançamentos que se repetem. Eles entram sozinhos na data certa."
      />
      <RecurrencesView
        today={today}
        rules={data.rules}
        upcoming={data.upcoming}
        monthlyExpenseCents={data.monthlyExpenseCents}
        monthlyIncomeCents={data.monthlyIncomeCents}
        accounts={accounts.map((a) => ({
          id: a.id,
          name: a.name,
          archived: a.archivedAt !== null,
        }))}
        cards={cards.map((c) => ({ id: c.id, name: c.name, archived: c.archivedAt !== null }))}
        categories={ordered.map((c) => ({
          id: c.id,
          name: c.name,
          archived: c.archivedAt !== null,
          kind: c.kind,
          parentId: c.parentId,
        }))}
      />
    </div>
  )
}
