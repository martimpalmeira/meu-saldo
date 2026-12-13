import type { Metadata } from "next"
import { CardsView } from "@/components/cards/cards-view"
import { PageHeader } from "@/components/shared/page-header"
import { todayInTimeZone } from "@/lib/dates"
import { requireSession } from "@/server/auth/session"
import { listAccounts } from "@/server/data/accounts"
import { getCardOverviews } from "@/server/data/credit-cards"
import { getPreferences } from "@/server/data/preferences"
import { syncRecurrences } from "@/server/data/recurrences"

export const metadata: Metadata = { title: "Cartões" }

export default async function CartoesPage() {
  const { user } = await requireSession()
  const prefs = await getPreferences(user.id)
  const today = todayInTimeZone(prefs.timezone)
  // Recurring occurrences due today appear even before the daily cron runs.
  await syncRecurrences(user.id, today)
  const [overviews, accounts] = await Promise.all([
    getCardOverviews(user.id, today),
    listAccounts(user.id),
  ])
  return (
    <div className="space-y-6">
      <PageHeader title="Cartões" description="Faturas, limite disponível e parcelas futuras." />
      <CardsView
        overviews={overviews}
        accounts={accounts.map((a) => ({ id: a.id, name: a.name }))}
      />
    </div>
  )
}
