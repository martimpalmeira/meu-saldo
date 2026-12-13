import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { InvoiceView } from "@/components/cards/invoice-view"
import { PageHeader } from "@/components/shared/page-header"
import { isIsoMonth, todayInTimeZone } from "@/lib/dates"
import { requireSession } from "@/server/auth/session"
import { listAccounts } from "@/server/data/accounts"
import { getInvoiceView } from "@/server/data/credit-cards"
import { getPreferences } from "@/server/data/preferences"
import { syncRecurrences } from "@/server/data/recurrences"

export const metadata: Metadata = { title: "Fatura do cartão" }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default async function CartaoPage({ params, searchParams }: PageProps<"/cartoes/[id]">) {
  const { user } = await requireSession()
  const [{ id }, query, prefs] = await Promise.all([params, searchParams, getPreferences(user.id)])
  if (!UUID.test(id)) notFound()
  const today = todayInTimeZone(prefs.timezone)
  // Recurring occurrences due today appear even before the daily cron runs.
  await syncRecurrences(user.id, today)
  const month = typeof query.fatura === "string" && isIsoMonth(query.fatura) ? query.fatura : null
  const [view, accounts] = await Promise.all([
    getInvoiceView(user.id, id, month, today),
    listAccounts(user.id),
  ])
  if (!view) notFound()
  return (
    <div className="space-y-6">
      <PageHeader title={view.card.name} description="Faturas, compras e pagamentos do cartão." />
      <InvoiceView
        key={view.invoice.referenceMonth}
        card={{
          id: view.card.id,
          name: view.card.name,
          limitCents: view.card.limitCents,
          archived: view.card.archivedAt !== null,
          defaultPaymentAccountId: view.card.defaultPaymentAccountId,
        }}
        invoice={view.invoice}
        items={view.items}
        currentMonth={view.currentMonth}
        prevMonth={view.prevMonth}
        nextMonth={view.nextMonth}
        usedCents={view.usedCents}
        accounts={accounts.map((a) => ({ id: a.id, name: a.name }))}
        today={today}
      />
    </div>
  )
}
