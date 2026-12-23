"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { useState } from "react"
import { Controller, useForm } from "react-hook-form"
import type { z } from "zod"
import { FormAlert } from "@/components/auth/form-alert"
import { ColorPicker } from "@/components/forms/color-picker"
import { MoneyInput } from "@/components/forms/money-input"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { callAction } from "@/lib/offline/call-action"
import { creditCardSchema } from "@/lib/validators/finance"
import type { ActionResult } from "@/server/actions/result"

export type CardFormValues = z.input<typeof creditCardSchema>
type Output = z.output<typeof creditCardSchema>

const NONE = "none"
const DAYS = Array.from({ length: 31 }, (_, i) => i + 1)

export const EMPTY_CARD: CardFormValues = {
  name: "",
  limitCents: 0n,
  closingDay: 1,
  dueDay: 10,
  defaultPaymentAccountId: null,
  color: 2,
  icon: "creditCard",
}

function DaySelect({
  id,
  value,
  onChange,
}: {
  id: string
  value: number
  onChange: (day: number) => void
}) {
  return (
    <Select value={String(value)} onValueChange={(v) => onChange(Number(v))}>
      <SelectTrigger id={id} className="w-full">
        <SelectValue />
      </SelectTrigger>
      <SelectContent className="max-h-64">
        {DAYS.map((d) => (
          <SelectItem key={d} value={String(d)}>
            Dia {d}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export function CardForm({
  defaultValues = EMPTY_CARD,
  accounts,
  submitLabel,
  onSubmit,
  onDone,
  secondaryAction,
}: {
  defaultValues?: CardFormValues
  accounts: { id: string; name: string }[]
  submitLabel: string
  onSubmit: (values: Output) => Promise<ActionResult<unknown>>
  onDone?: () => void
  secondaryAction?: React.ReactNode
}) {
  const [formError, setFormError] = useState<string | null>(null)
  const form = useForm<CardFormValues, unknown, Output>({
    resolver: zodResolver(creditCardSchema),
    defaultValues: {
      ...defaultValues,
      defaultPaymentAccountId: defaultValues.defaultPaymentAccountId ?? accounts[0]?.id ?? null,
    },
    mode: "onTouched",
  })
  const { errors, isSubmitting } = form.formState

  const submit = form.handleSubmit(async (values) => {
    setFormError(null)
    const result = await callAction(onSubmit(values))
    if (!result.ok) {
      setFormError(result.error)
      return
    }
    onDone?.()
  })

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      {formError ? <FormAlert>{formError}</FormAlert> : null}
      <FieldGroup>
        <Field data-invalid={!!errors.name}>
          <FieldLabel htmlFor="card-name">Nome do cartão</FieldLabel>
          <Input
            id="card-name"
            placeholder="Ex.: Nubank, Itaú Visa"
            autoComplete="off"
            aria-invalid={!!errors.name}
            {...form.register("name")}
          />
          <FieldError>{errors.name?.message}</FieldError>
        </Field>

        <Controller
          control={form.control}
          name="limitCents"
          render={({ field }) => (
            <Field data-invalid={!!errors.limitCents}>
              <FieldLabel htmlFor="card-limit">Limite</FieldLabel>
              <MoneyInput
                id="card-limit"
                value={BigInt(field.value ?? 0)}
                onValueChange={field.onChange}
                onBlur={field.onBlur}
              />
              <FieldError>{errors.limitCents?.message}</FieldError>
            </Field>
          )}
        />

        <div className="grid grid-cols-2 gap-3">
          <Controller
            control={form.control}
            name="closingDay"
            render={({ field }) => (
              <Field>
                <FieldLabel htmlFor="card-closing">Fecha no</FieldLabel>
                <DaySelect
                  id="card-closing"
                  value={Number(field.value)}
                  onChange={field.onChange}
                />
              </Field>
            )}
          />
          <Controller
            control={form.control}
            name="dueDay"
            render={({ field }) => (
              <Field>
                <FieldLabel htmlFor="card-due">Vence no</FieldLabel>
                <DaySelect id="card-due" value={Number(field.value)} onChange={field.onChange} />
              </Field>
            )}
          />
        </div>
        <FieldDescription className="-mt-3">
          Você encontra essas datas no app do banco ou na fatura. Compras a partir do dia do
          fechamento entram na fatura seguinte.
        </FieldDescription>

        {accounts.length > 0 ? (
          <Controller
            control={form.control}
            name="defaultPaymentAccountId"
            render={({ field }) => (
              <Field>
                <FieldLabel htmlFor="card-account">Conta que paga a fatura</FieldLabel>
                <Select
                  value={field.value ?? NONE}
                  onValueChange={(v) => field.onChange(v === NONE ? null : v)}
                >
                  <SelectTrigger id="card-account" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>Decidir na hora de pagar</SelectItem>
                    {accounts.map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {a.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            )}
          />
        ) : null}

        <Controller
          control={form.control}
          name="color"
          render={({ field }) => (
            <ColorPicker name="card-color" value={Number(field.value)} onChange={field.onChange} />
          )}
        />
      </FieldGroup>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        {secondaryAction}
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Salvando..." : submitLabel}
        </Button>
      </div>
    </form>
  )
}
