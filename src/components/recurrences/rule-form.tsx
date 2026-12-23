"use client"

import { useId, useState } from "react"
import { FormAlert } from "@/components/auth/form-alert"
import { MoneyInput } from "@/components/forms/money-input"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { FieldError } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { describeSchedule, type Frequency, REPEAT_PRESETS } from "@/lib/recurrence"
import { recurringRuleSchema } from "@/lib/validators/recurrences"
import { callAction } from "@/lib/offline/call-action"
import { updateRecurrenceAction } from "@/server/actions/recurrences"
import type { RecurrenceListItem } from "@/server/data/recurrences"

export type Option = { id: string; name: string; archived: boolean }
export type CategoryOption = Option & { kind: "expense" | "income"; parentId: string | null }

type Errors = Partial<Record<string, string>>

/** Edits a rule (spec 7.9): changes apply to the occurrences not created yet. */
export function RuleForm({
  rule,
  accounts,
  cards,
  categories,
  onDone,
}: {
  rule: RecurrenceListItem
  accounts: Option[]
  cards: Option[]
  categories: CategoryOption[]
  onDone: () => void
}) {
  const uid = useId()
  const [amountCents, setAmountCents] = useState(rule.amountCents)
  const [description, setDescription] = useState(rule.description)
  const [categoryId, setCategoryId] = useState(rule.categoryId)
  const [source, setSource] = useState(
    rule.creditCardId ? `c:${rule.creditCardId}` : `a:${rule.accountId}`,
  )
  const [schedule, setSchedule] = useState(`${rule.frequency}-${rule.interval}`)
  const [nextDate, setNextDate] = useState(rule.nextDate ?? "")
  const [endDate, setEndDate] = useState(rule.endDate ?? "")
  const [autoMarkAsPaid, setAutoMarkAsPaid] = useState(rule.autoMarkAsPaid)
  const [errors, setErrors] = useState<Errors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  const usable = <T extends Option>(list: T[], current: string | null) =>
    list.filter((o) => !o.archived || o.id === current)
  const ownCategories = usable(
    categories.filter((c) => c.kind === rule.type),
    rule.categoryId,
  )
  const onCard = source.startsWith("c:")
  // The rule's own schedule stays available even if it is not one of the presets.
  const presets = REPEAT_PRESETS.some((p) => p.key === schedule)
    ? REPEAT_PRESETS
    : [
        ...REPEAT_PRESETS,
        {
          key: schedule,
          label: describeSchedule(rule).split(",")[0]!,
          frequency: rule.frequency,
          interval: rule.interval,
        },
      ]
  const [frequency, interval] = schedule.split("-") as [Frequency, string]

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setFormError(null)
    const parsed = recurringRuleSchema.safeParse({
      id: rule.id,
      amountCents,
      description,
      categoryId,
      accountId: onCard ? null : source.slice(2),
      creditCardId: onCard ? source.slice(2) : null,
      frequency,
      interval: Number(interval),
      nextDate,
      endDate: endDate || null,
      autoMarkAsPaid,
    })
    if (!parsed.success) {
      const next: Errors = {}
      for (const issue of parsed.error.issues)
        next[String(issue.path[0] ?? "form")] ??= issue.message
      setErrors(next)
      return
    }
    setErrors({})
    setPending(true)
    const result = await callAction(updateRecurrenceAction(parsed.data))
    setPending(false)
    if (!result.ok) setFormError(result.error)
    else onDone()
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      {formError ? <FormAlert>{formError}</FormAlert> : null}
      <p className="rounded-lg bg-muted px-3 py-2 text-sm">
        As mudanças valem para os próximos lançamentos. Os que já estão na lista continuam como
        estão; para mudar um deles, abra-o em Transações.
      </p>

      <div className="space-y-2">
        <Label htmlFor={`${uid}-amount`}>Valor</Label>
        <MoneyInput
          id={`${uid}-amount`}
          value={amountCents}
          onValueChange={(v) => setAmountCents(v < 0n ? -v : v)}
          aria-invalid={Boolean(errors.amountCents)}
          className="h-12 text-xl font-semibold"
        />
        {errors.amountCents ? <FieldError>{errors.amountCents}</FieldError> : null}
      </div>

      <div className="space-y-2">
        <Label htmlFor={`${uid}-description`}>
          Descrição <span className="font-normal text-muted-foreground">(opcional)</span>
        </Label>
        <Input
          id={`${uid}-description`}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={120}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="min-w-0 space-y-2">
          <Label htmlFor={`${uid}-category`}>Categoria</Label>
          <Select value={categoryId} onValueChange={setCategoryId}>
            <SelectTrigger id={`${uid}-category`} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ownCategories.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.parentId ? `  ${c.name}` : c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {errors.categoryId ? <FieldError>{errors.categoryId}</FieldError> : null}
        </div>
        <div className="min-w-0 space-y-2">
          <Label htmlFor={`${uid}-source`}>
            {rule.type === "income" ? "Entra em" : "Paga com"}
          </Label>
          <Select value={source} onValueChange={setSource}>
            <SelectTrigger
              id={`${uid}-source`}
              className="w-full"
              aria-invalid={Boolean(errors.accountId)}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectLabel>Contas</SelectLabel>
                {usable(accounts, rule.accountId).map((a) => (
                  <SelectItem key={a.id} value={`a:${a.id}`}>
                    {a.name}
                  </SelectItem>
                ))}
              </SelectGroup>
              {rule.type === "expense" ? (
                <SelectGroup>
                  <SelectLabel>Cartões de crédito</SelectLabel>
                  {usable(cards, rule.creditCardId).map((c) => (
                    <SelectItem key={c.id} value={`c:${c.id}`}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectGroup>
              ) : null}
            </SelectContent>
          </Select>
          {errors.accountId ? <FieldError>{errors.accountId}</FieldError> : null}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="min-w-0 space-y-2">
          <Label htmlFor={`${uid}-schedule`}>Repete</Label>
          <Select value={schedule} onValueChange={setSchedule}>
            <SelectTrigger id={`${uid}-schedule`} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {presets.map((p) => (
                <SelectItem key={p.key} value={p.key}>
                  {p.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="min-w-0 space-y-2">
          <Label htmlFor={`${uid}-next`}>Próximo lançamento</Label>
          <Input
            id={`${uid}-next`}
            type="date"
            value={nextDate}
            onChange={(e) => setNextDate(e.target.value)}
            aria-invalid={Boolean(errors.nextDate)}
          />
          {errors.nextDate ? <FieldError>{errors.nextDate}</FieldError> : null}
        </div>
      </div>
      {nextDate ? (
        <p className="-mt-2 text-sm text-muted-foreground" aria-live="polite">
          {describeSchedule({ frequency, interval: Number(interval), startDate: nextDate })}.
        </p>
      ) : null}

      <div className="space-y-2">
        <Label htmlFor={`${uid}-end`}>
          Até quando? <span className="font-normal text-muted-foreground">(opcional)</span>
        </Label>
        <Input
          id={`${uid}-end`}
          type="date"
          value={endDate}
          min={nextDate || undefined}
          onChange={(e) => setEndDate(e.target.value)}
          aria-invalid={Boolean(errors.endDate)}
        />
        {errors.endDate ? <FieldError>{errors.endDate}</FieldError> : null}
      </div>

      {onCard ? null : (
        <label className="flex items-start gap-2 text-sm">
          <Checkbox
            checked={autoMarkAsPaid}
            onCheckedChange={(v) => setAutoMarkAsPaid(v === true)}
            className="mt-0.5"
          />
          <span>
            Marcar como {rule.type === "income" ? "recebido" : "pago"} sozinho (ex.: débito
            automático)
          </span>
        </label>
      )}

      <div className="flex justify-end">
        <Button type="submit" size="lg" className="sm:min-w-40" disabled={pending}>
          {pending ? "Salvando..." : "Salvar alterações"}
        </Button>
      </div>
    </form>
  )
}
