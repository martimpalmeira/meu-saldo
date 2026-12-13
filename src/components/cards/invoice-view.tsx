"use client"

import { ArrowLeft, ChevronLeft, ChevronRight, Receipt, Wallet } from "lucide-react"
import Link from "next/link"
import { useState } from "react"
import { QuickAddButton } from "@/components/forms/quick-add"
import { EmptyState } from "@/components/shared/empty-state"
import { ResponsiveDialog } from "@/components/shared/responsive-dialog"
import { TransactionRow } from "@/components/transactions/transaction-row"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { formatShortDate } from "@/lib/dates"
import { invoiceLabel } from "@/lib/invoice"
import { formatCents } from "@/lib/money"
import type { InvoiceSummary } from "@/server/data/credit-cards"
import type { TransactionListItem } from "@/server/data/transactions"
import { InvoiceStatusBadge } from "./invoice-status-badge"
import { LimitBar } from "./limit-bar"
import { PayInvoiceForm } from "./pay-invoice-form"

export function InvoiceView({
  card,
  invoice,
  items,
  currentMonth,
  prevMonth,
  nextMonth,
  usedCents,
  accounts,
  today,
}: {
  card: {
    id: string
    name: string
    limitCents: bigint
    archived: boolean
    defaultPaymentAccountId: string | null
  }
  invoice: InvoiceSummary
  items: TransactionListItem[]
  currentMonth: string
  prevMonth: string | null
  nextMonth: string | null
  usedCents: bigint
  accounts: { id: string; name: string }[]
  today: string
}) {
  const [paying, setPaying] = useState(false)
  const href = (month: string) =>
    (month === currentMonth
      ? `/cartoes/${card.id}`
      : `/cartoes/${card.id}?fatura=${month}`) as never
  const label = invoiceLabel(invoice.referenceMonth)
  const purchases = items.filter((i) => i.type !== "transfer")
  const payments = items.filter((i) => i.type === "transfer")

  return (
    <div className="space-y-6">
      <Link
        href="/cartoes"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
      >
        <ArrowLeft aria-hidden className="size-4" />
        Cartões
      </Link>

      <Card className="gap-4 px-4 py-4">
        <nav aria-label="Faturas" className="flex items-center justify-between gap-2">
          {prevMonth ? (
            <Button asChild variant="ghost" size="icon">
              <Link href={href(prevMonth)} aria-label="Fatura anterior">
                <ChevronLeft aria-hidden />
              </Link>
            </Button>
          ) : (
            <span className="size-10" />
          )}
          <div className="text-center">
            <h2 className="text-lg font-semibold">{label}</h2>
            {invoice.referenceMonth !== currentMonth ? (
              <Link href={href(currentMonth)} className="text-sm text-primary hover:underline">
                Ir para a fatura atual
              </Link>
            ) : (
              <p className="text-sm text-muted-foreground">Fatura atual</p>
            )}
          </div>
          {nextMonth ? (
            <Button asChild variant="ghost" size="icon">
              <Link href={href(nextMonth)} aria-label="Próxima fatura">
                <ChevronRight aria-hidden />
              </Link>
            </Button>
          ) : (
            <span className="size-10" />
          )}
        </nav>

        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              Total da fatura <InvoiceStatusBadge status={invoice.status} />
            </p>
            <p className="money text-3xl font-semibold">{formatCents(invoice.totalCents)}</p>
          </div>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
            <dt className="text-muted-foreground">Fecha em</dt>
            <dd>{formatShortDate(invoice.closingDate)}</dd>
            <dt className="text-muted-foreground">Vence em</dt>
            <dd>{formatShortDate(invoice.dueDate)}</dd>
            {invoice.paidCents > 0n ? (
              <>
                <dt className="text-muted-foreground">Já pago</dt>
                <dd className="money">{formatCents(invoice.paidCents)}</dd>
              </>
            ) : null}
            {invoice.paidCents > 0n && invoice.remainingCents > 0n ? (
              <>
                <dt className="text-muted-foreground">Falta pagar</dt>
                <dd className="money font-semibold">{formatCents(invoice.remainingCents)}</dd>
              </>
            ) : null}
          </dl>
        </div>

        <div className="flex flex-wrap gap-2">
          {invoice.remainingCents > 0n ? (
            <Button onClick={() => setPaying(true)}>
              <Wallet aria-hidden data-icon="inline-start" />
              Pagar fatura
            </Button>
          ) : null}
          {card.archived ? null : (
            <QuickAddButton cardId={card.id} variant="outline">
              Nova compra
            </QuickAddButton>
          )}
        </div>

        <LimitBar limitCents={card.limitCents} usedCents={usedCents} />
      </Card>

      {purchases.length === 0 && payments.length === 0 ? (
        <EmptyState
          icon={Receipt}
          title="Nenhuma compra nesta fatura"
          description="As compras no cartão aparecem aqui, na fatura em que vão ser cobradas."
        />
      ) : (
        <>
          {purchases.length > 0 ? (
            <section aria-labelledby="compras" className="space-y-2">
              <h2 id="compras" className="px-1 text-sm font-semibold text-muted-foreground">
                Compras ({purchases.length})
              </h2>
              <Card className="gap-0 divide-y overflow-hidden py-0">
                {purchases.map((item) => (
                  <TransactionRow key={item.id} item={item} />
                ))}
              </Card>
            </section>
          ) : null}
          {payments.length > 0 ? (
            <section aria-labelledby="pagamentos" className="space-y-2">
              <h2 id="pagamentos" className="px-1 text-sm font-semibold text-muted-foreground">
                Pagamentos
              </h2>
              <Card className="gap-0 divide-y overflow-hidden py-0">
                {payments.map((item) => (
                  <TransactionRow key={item.id} item={item} />
                ))}
              </Card>
            </section>
          ) : null}
        </>
      )}

      <ResponsiveDialog
        open={paying}
        onOpenChange={setPaying}
        title="Pagar fatura"
        description={`${label} do ${card.name}.`}
      >
        {paying ? (
          <PayInvoiceForm
            cardId={card.id}
            referenceMonth={invoice.referenceMonth}
            remainingCents={invoice.remainingCents}
            accounts={accounts}
            defaultAccountId={card.defaultPaymentAccountId}
            today={today}
            onDone={() => setPaying(false)}
          />
        ) : null}
      </ResponsiveDialog>
    </div>
  )
}
