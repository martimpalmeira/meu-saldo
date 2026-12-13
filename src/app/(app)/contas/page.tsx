import type { Metadata } from "next"
import { AccountsView } from "@/components/accounts/accounts-view"
import { PageHeader } from "@/components/shared/page-header"
import { requireSession } from "@/server/auth/session"
import { getTotalBalance, listAccounts } from "@/server/data/accounts"

export const metadata: Metadata = { title: "Contas" }

export default async function ContasPage() {
  const { user } = await requireSession()
  const [accounts, totalCents] = await Promise.all([
    listAccounts(user.id, { includeArchived: true }),
    getTotalBalance(user.id),
  ])
  return (
    <div className="space-y-6">
      <PageHeader
        title="Contas"
        description="Seus bancos, carteira e investimentos em um só lugar."
      />
      <AccountsView accounts={accounts} totalCents={totalCents} />
    </div>
  )
}
