import type { Metadata } from "next"
import { BudgetsView } from "@/components/budgets/budgets-view"
import { PageHeader } from "@/components/shared/page-header"
import { isIsoMonth, monthOf, todayInTimeZone } from "@/lib/dates"
import { requireSession } from "@/server/auth/session"
import { getBudgetMonth } from "@/server/data/budgets"
import { getPreferences } from "@/server/data/preferences"
import { syncRecurrences } from "@/server/data/recurrences"

export const metadata: Metadata = { title: "Orçamentos" }

export default async function OrcamentosPage({ searchParams }: PageProps<"/orcamentos">) {
  const { user } = await requireSession()
  const [prefs, params] = await Promise.all([getPreferences(user.id), searchParams])
  const today = todayInTimeZone(prefs.timezone)
  await syncRecurrences(user.id, today)
  const asked = typeof params.mes === "string" ? params.mes : null
  const month = asked && isIsoMonth(asked) ? asked : monthOf(today)
  const data = await getBudgetMonth(user.id, month, today)

  return (
    <div className="space-y-6">
      <PageHeader
        title="Orçamentos"
        description="Defina quanto quer gastar em cada categoria no mês e acompanhe o que ainda pode gastar."
      />
      <BudgetsView key={month} data={data} currentMonth={monthOf(today)} />
    </div>
  )
}
