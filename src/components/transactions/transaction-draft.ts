import { type IsoDate, todayInTimeZone } from "@/lib/dates"
import type { OfflineFormData } from "@/lib/offline/protocol"
import { REPEAT_PRESETS } from "@/lib/recurrence"
import type { TransactionInput } from "@/lib/validators/transactions"
import type { TransactionDraft, TransactionKind } from "./transaction-form"

export type NewDraftOptions = {
  type?: TransactionKind
  accountId?: string
  cardId?: string
  /** Opens with "Repetir: todo mês" already chosen ("Nova recorrência"). */
  repeat?: boolean
}

/** "Today" now, not when the form data was loaded (the app may stay open past midnight). */
export const withToday = <T extends OfflineFormData>(data: T): T => ({
  ...data,
  today: todayInTimeZone(data.timezone),
})

/** Whether a transaction can be recorded at all. */
export const canRecord = (data: OfflineFormData) =>
  data.accounts.some((a) => !a.archived) || data.cards.some((c) => !c.archived)

export function newDraft(data: OfflineFormData, options: NewDraftOptions = {}): TransactionDraft {
  const active = data.accounts.filter((a) => !a.archived)
  const preferred =
    active.find((a) => a.id === options.accountId) ??
    active.find((a) => a.id === data.lastAccountId) ??
    active[0]
  const type = options.type ?? "expense"
  // The card asked for, or the last one used when nothing else was asked for.
  const activeCards = data.cards.filter((c) => !c.archived)
  const card =
    type === "expense"
      ? (activeCards.find((c) => c.id === options.cardId) ??
        (options.accountId ? undefined : activeCards.find((c) => c.id === data.lastCardId)) ??
        (preferred ? undefined : activeCards[0]))
      : undefined
  return {
    type,
    amountCents: 0n,
    date: data.today,
    description: "",
    notes: "",
    tags: [],
    status: "paid",
    categoryId: null,
    accountId: preferred?.id ?? null,
    creditCardId: card?.id ?? null,
    installments: 1,
    repeat: options.repeat ? "monthly-1" : "none",
    fromAccountId: preferred?.id ?? null,
    toAccountId: active.find((a) => a.id !== preferred?.id)?.id ?? null,
  }
}

/** Form values of an entry that is still on the device, to correct and send it again. */
export function draftFromInput(values: TransactionInput): TransactionDraft {
  const transfer = values.type === "transfer"
  const repeat = transfer ? null : (values.repeat ?? null)
  const preset = REPEAT_PRESETS.find(
    (p) => p.frequency === repeat?.frequency && p.interval === repeat.interval,
  )
  return {
    type: values.type,
    amountCents: values.amountCents,
    date: values.date,
    description: values.description ?? "",
    notes: values.notes ?? "",
    tags: values.tags,
    status: values.status,
    categoryId: transfer ? null : values.categoryId,
    accountId: transfer ? null : (values.accountId ?? null),
    creditCardId: values.type === "expense" ? (values.creditCardId ?? null) : null,
    installments: values.type === "expense" ? values.installments : 1,
    fromAccountId: transfer ? values.fromAccountId : null,
    toAccountId: transfer ? values.toAccountId : null,
    repeat: preset?.key ?? "none",
    repeatEndDate: (repeat?.endDate as IsoDate | null | undefined) ?? "",
    autoMarkAsPaid: repeat?.autoMarkAsPaid ?? false,
  }
}
