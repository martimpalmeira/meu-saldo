import type { Metadata } from "next"
import { GoalsView } from "@/components/goals/goals-view"
import { PageHeader } from "@/components/shared/page-header"
import { todayInTimeZone } from "@/lib/dates"
import { requireSession } from "@/server/auth/session"
import { listAccounts } from "@/server/data/accounts"
import { listGoals } from "@/server/data/goals"
import { getPreferences } from "@/server/data/preferences"

export const metadata: Metadata = { title: "Metas" }

export default async function MetasPage() {
  const { user } = await requireSession()
  const prefs = await getPreferences(user.id)
  const today = todayInTimeZone(prefs.timezone)
  const [goals, accounts] = await Promise.all([
    listGoals(user.id, today),
    listAccounts(user.id, { includeArchived: true }),
  ])
  return (
    <div className="space-y-6">
      <PageHeader
        title="Metas"
        description="Junte dinheiro para o que importa, um passo de cada vez."
      />
      <GoalsView
        goals={goals}
        today={today}
        accounts={accounts.map((a) => ({
          id: a.id,
          name: a.name,
          archived: a.archivedAt !== null,
        }))}
      />
    </div>
  )
}
