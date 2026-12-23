"use client"

import { useId, useState } from "react"
import { FormAlert } from "@/components/auth/form-alert"
import { MoneyInput } from "@/components/forms/money-input"
import { Button } from "@/components/ui/button"
import { FieldError } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { formatCents } from "@/lib/money"
import { payInvoiceSchema } from "@/lib/validators/finance"
import { callAction } from "@/lib/offline/call-action"
import { payInvoiceAction } from "@/server/actions/credit-cards"
import { toastCreated } from "@/components/transactions/undo-toast"

/** Pays an invoice in full (default) or in part, from one of the user's accounts. */
export function PayInvoiceForm({
  cardId,
  referenceMonth,
  remainingCents,
  accounts,
  defaultAccountId,
  today,
  onDone,
}: {
  cardId: string
  referenceMonth: string
  remainingCents: bigint
  accounts: { id: string; name: string }[]
  defaultAccountId: string | null
  today: string
  onDone: () => void
}) {
  const uid = useId()
  const [accountId, setAccountId] = useState(
    accounts.find((a) => a.id === defaultAccountId)?.id ?? accounts[0]?.id ?? "",
  )
  const [amountCents, setAmountCents] = useState(remainingCents)
  const [date, setDate] = useState(today)
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  if (accounts.length === 0) {
    return (
      <p className="text-muted-foreground">
        Cadastre uma conta em Contas para registrar o pagamento da fatura.
      </p>
    )
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setFormError(null)
    const parsed = payInvoiceSchema.safeParse({
      cardId,
      referenceMonth,
      accountId,
      amountCents,
      date,
    })
    if (!parsed.success) {
      const next: Partial<Record<string, string>> = {}
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.message
      setErrors(next)
      return
    }
    if (amountCents > remainingCents) {
      setErrors({ amountCents: `O máximo é ${formatCents(remainingCents)}.` })
      return
    }
    setErrors({})
    setPending(true)
    const result = await callAction(payInvoiceAction(parsed.data))
    setPending(false)
    if (!result.ok) {
      setFormError(result.error)
      return
    }
    onDone()
    toastCreated(
      result.data.ids,
      amountCents === remainingCents ? "Fatura paga!" : "Pagamento registrado!",
    )
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      {formError ? <FormAlert>{formError}</FormAlert> : null}
      <div className="space-y-2">
        <Label htmlFor={`${uid}-amount`}>Quanto vai pagar?</Label>
        <MoneyInput
          id={`${uid}-amount`}
          value={amountCents}
          onValueChange={(v) => setAmountCents(v < 0n ? -v : v)}
          className="h-12 text-2xl font-semibold"
          aria-invalid={Boolean(errors.amountCents)}
          aria-describedby={`${uid}-amount-hint`}
        />
        <p id={`${uid}-amount-hint`} className="text-sm text-muted-foreground">
          Falta pagar <span className="money">{formatCents(remainingCents)}</span>. Pode pagar só
          uma parte; o resto fica em aberto nesta fatura.
        </p>
        {errors.amountCents ? <FieldError>{errors.amountCents}</FieldError> : null}
      </div>
      <div className="space-y-2">
        <Label htmlFor={`${uid}-account`}>Pagar com a conta</Label>
        <Select value={accountId} onValueChange={setAccountId}>
          <SelectTrigger
            id={`${uid}-account`}
            className="w-full"
            aria-invalid={Boolean(errors.accountId)}
          >
            <SelectValue placeholder="Escolha a conta" />
          </SelectTrigger>
          <SelectContent>
            {accounts.map((a) => (
              <SelectItem key={a.id} value={a.id}>
                {a.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {errors.accountId ? <FieldError>{errors.accountId}</FieldError> : null}
      </div>
      <div className="space-y-2">
        <Label htmlFor={`${uid}-date`}>Data do pagamento</Label>
        <Input
          id={`${uid}-date`}
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          aria-invalid={Boolean(errors.date)}
        />
        {errors.date ? <FieldError>{errors.date}</FieldError> : null}
      </div>
      <div className="flex justify-end">
        <Button type="submit" size="lg" className="w-full sm:w-auto sm:min-w-40" disabled={pending}>
          {pending ? "Pagando..." : "Confirmar pagamento"}
        </Button>
      </div>
    </form>
  )
}
