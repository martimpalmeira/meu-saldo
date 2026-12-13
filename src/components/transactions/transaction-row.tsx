"use client"

import { ArrowLeftRight, Clock, Repeat } from "lucide-react"
import { useQuickAdd } from "@/components/forms/quick-add"
import { IconChip } from "@/components/shared/icon-chip"
import { Badge } from "@/components/ui/badge"
import { Checkbox } from "@/components/ui/checkbox"
import { describeSchedule } from "@/lib/recurrence"
import { cn } from "@/lib/utils"
import type { TransactionListItem } from "@/server/data/transactions"
import { SignedAmount } from "./signed-amount"
import type { TransactionDraft } from "./transaction-form"

/** Editable values of a listed transaction (transfers: from/to come from both legs). */
export function draftFromItem(item: TransactionListItem): TransactionDraft {
  const transferFrom = item.direction === "out" ? item.accountId : item.counterpartAccountId
  const transferTo = item.direction === "out" ? item.counterpartAccountId : item.accountId
  const isPayment = item.type === "transfer" && isInvoicePayment(item)
  return {
    id: item.id,
    type: item.type,
    amountCents: item.amountCents,
    date: item.date,
    description: item.description,
    notes: item.notes ?? "",
    tags: item.tags,
    status: item.status,
    categoryId: item.categoryId,
    accountId: item.accountId,
    creditCardId: item.type === "transfer" ? null : item.creditCardId,
    installments: item.installmentTotal ?? 1,
    installment:
      item.installmentNumber && item.installmentTotal
        ? { number: item.installmentNumber, total: item.installmentTotal }
        : null,
    paymentLocked: isPayment,
    recurrence:
      item.recurrenceFrequency && item.recurrenceInterval && item.recurrenceStartDate
        ? {
            label: describeSchedule({
              frequency: item.recurrenceFrequency,
              interval: item.recurrenceInterval,
              startDate: item.recurrenceStartDate,
            }),
          }
        : null,
    fromAccountId: item.type === "transfer" ? transferFrom : item.accountId,
    toAccountId: item.type === "transfer" ? transferTo : null,
  }
}

/** Transfer between an account and a card: an invoice payment. */
function isInvoicePayment(item: TransactionListItem) {
  return item.creditCardId !== null || item.counterpartCardName !== null
}

export function transactionTitle(item: TransactionListItem) {
  const suffix = item.installmentNumber
    ? ` (${item.installmentNumber}/${item.installmentTotal})`
    : ""
  if (item.description) return item.description + suffix
  if (item.type !== "transfer" && suffix) return (item.categoryName ?? "Compra") + suffix
  if (item.type === "transfer") return "Transferência"
  return item.categoryName ?? "Sem categoria"
}

function subtitle(item: TransactionListItem) {
  if (item.type === "transfer") {
    const own = item.accountName ?? item.creditCardName
    const other = item.counterpartAccountName ?? item.counterpartCardName
    const from = item.direction === "out" ? own : other
    const to = item.direction === "out" ? other : own
    return `${from ?? "?"} → ${to ?? "?"}`
  }
  const categoryLabel = item.parentCategoryName
    ? `${item.parentCategoryName} › ${item.categoryName}`
    : item.categoryName
  return [item.description ? categoryLabel : null, item.accountName ?? item.creditCardName]
    .filter(Boolean)
    .join(" · ")
}

export function TransactionRow({
  item,
  selected,
  onSelectedChange,
  showDirection = false,
}: {
  item: TransactionListItem
  /** When given, the row shows a selection checkbox. */
  selected?: boolean
  onSelectedChange?: (selected: boolean) => void
  /** Transfers seen from a specific account show + or −. */
  showDirection?: boolean
}) {
  const { open } = useQuickAdd()
  const title = transactionTitle(item)
  return (
    <div
      className={cn(
        "flex items-center gap-3 px-3 py-2.5 transition-colors sm:px-4",
        selected && "bg-primary-soft/60",
      )}
    >
      {onSelectedChange ? (
        <Checkbox
          checked={selected}
          onCheckedChange={(v) => onSelectedChange(v === true)}
          aria-label={`Selecionar ${title}`}
          className="size-5"
        />
      ) : null}
      <button
        type="button"
        onClick={() => open({ edit: draftFromItem(item) })}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-lg text-left focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        aria-label={`Editar ${title}`}
      >
        {item.type === "transfer" ? (
          <span
            aria-hidden
            className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground"
          >
            <ArrowLeftRight className="size-5" />
          </span>
        ) : (
          <IconChip icon={item.categoryIcon ?? "other"} color={item.categoryColor ?? 12} />
        )}
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{title}</span>
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
            <span className="truncate">{subtitle(item)}</span>
            {item.recurringRuleId ? (
              <span className="inline-flex items-center gap-1" title="Lançamento recorrente">
                <Repeat aria-hidden className="size-3.5" />
                <span className="sr-only">Recorrente</span>
              </span>
            ) : null}
            {item.status === "pending" ? (
              <Badge variant="outline" className="gap-1 border-warning/50 font-normal text-warning">
                <Clock aria-hidden className="size-3" />
                Pendente
              </Badge>
            ) : null}
            {item.tags.map((t) => (
              <Badge key={t} variant="secondary" className="font-normal">
                #{t}
              </Badge>
            ))}
          </span>
        </span>
        <SignedAmount
          kind={item.type}
          cents={item.amountCents}
          direction={showDirection ? item.direction : undefined}
        />
      </button>
    </div>
  )
}
