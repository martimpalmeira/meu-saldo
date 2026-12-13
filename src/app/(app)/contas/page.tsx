import type { Metadata } from "next"
import { AccountsView, type Balance } from "@/components/accounts/accounts-view"
import { PageHeader } from "@/components/shared/page-header"
import { monthBounds, monthOf, todayInTimeZone } from "@/lib/dates"
import { requireSession } from "@/server/auth/session"
import { listAccounts } from "@/server/data/accounts"
import { getPreferences } from "@/server/data/preferences"
import { syncRecurrences } from "@/server/data/recurrences"
import { getAccountBalances, getBalanceTotals } from "@/server/data/transactions"

export const metadata: Metadata = { title: "Contas" }

export default async function ContasPage() {
  const { user } = await requireSession()
  const prefs = await getPreferences(user.id)
  const today = todayInTimeZone(prefs.timezone)
  await syncRecurrences(user.id, today)
  const { end } = monthBounds(monthOf(today))
  const [accounts, balances, totals] = await Promise.all([
    listAccounts(user.id, { includeArchived: true }),
    getAccountBalances(user.id, end),
    getBalanceTotals(user.id, end),
  ])
  return (
    <div className="space-y-6">
      <PageHeader
        title="Contas"
        description="Seus bancos, carteira e investimentos em um só lugar."
      />
      <AccountsView
        accounts={accounts}
        balances={Object.fromEntries(balances) as Record<string, Balance>}
        totals={totals}
      />
    </div>
  )
}
