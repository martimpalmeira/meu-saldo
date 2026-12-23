"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { useState } from "react"
import { Controller, useForm, useWatch } from "react-hook-form"
import type { z } from "zod"
import { FormAlert } from "@/components/auth/form-alert"
import { ColorPicker } from "@/components/forms/color-picker"
import { IconPicker } from "@/components/forms/icon-picker"
import { MoneyInput } from "@/components/forms/money-input"
import { IconChip } from "@/components/shared/icon-chip"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { ACCOUNT_ICON_KEYS } from "@/lib/catalog/icons"
import { ACCOUNT_TYPES, type AccountTypeKey } from "@/lib/catalog/labels"
import { callAction } from "@/lib/offline/call-action"
import { formatCents } from "@/lib/money"
import { cn } from "@/lib/utils"
import { accountSchema } from "@/lib/validators/finance"
import type { ActionResult } from "@/server/actions/result"

export type AccountFormValues = z.input<typeof accountSchema>
type Output = z.output<typeof accountSchema>

export const EMPTY_ACCOUNT: AccountFormValues = {
  name: "",
  type: "checking",
  initialBalanceCents: 0n,
  color: 1,
  icon: "landmark",
  includeInTotal: true,
}

export function AccountForm({
  defaultValues = EMPTY_ACCOUNT,
  submitLabel,
  balanceLabel = "Saldo atual",
  onSubmit,
  onDone,
  secondaryAction,
}: {
  defaultValues?: AccountFormValues
  submitLabel: string
  balanceLabel?: string
  onSubmit: (values: Output) => Promise<ActionResult<unknown>>
  onDone?: () => void
  secondaryAction?: React.ReactNode
}) {
  const [formError, setFormError] = useState<string | null>(null)
  const [iconTouched, setIconTouched] = useState(defaultValues !== EMPTY_ACCOUNT)
  const form = useForm<AccountFormValues, unknown, Output>({
    resolver: zodResolver(accountSchema),
    defaultValues,
    mode: "onTouched",
  })
  const { errors, isSubmitting } = form.formState
  const [name, icon, color, balance] = useWatch({
    control: form.control,
    name: ["name", "icon", "color", "initialBalanceCents"],
  })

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

      <div className="flex items-center gap-3 rounded-xl border bg-muted/40 p-3" aria-hidden>
        <IconChip icon={icon} color={Number(color)} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{name || "Nova conta"}</p>
          <p className="money text-sm text-muted-foreground">{formatCents(BigInt(balance ?? 0))}</p>
        </div>
      </div>

      <FieldGroup>
        <Field data-invalid={!!errors.name}>
          <FieldLabel htmlFor="account-name">Nome</FieldLabel>
          <Input
            id="account-name"
            placeholder="Ex.: Nubank, Carteira, Poupança Caixa"
            autoComplete="off"
            aria-invalid={!!errors.name}
            {...form.register("name")}
          />
          <FieldError>{errors.name?.message}</FieldError>
        </Field>

        <Controller
          control={form.control}
          name="type"
          render={({ field }) => (
            <fieldset className="min-w-0">
              <legend className="mb-2 text-sm font-medium">Tipo</legend>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {(Object.keys(ACCOUNT_TYPES) as AccountTypeKey[]).map((key) => (
                  <label
                    key={key}
                    className={cn(
                      "flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
                      field.value === key &&
                        "border-primary bg-primary-soft text-primary-soft-foreground",
                    )}
                  >
                    <input
                      type="radio"
                      name={field.name}
                      value={key}
                      checked={field.value === key}
                      onChange={() => {
                        field.onChange(key)
                        if (!iconTouched) form.setValue("icon", ACCOUNT_TYPES[key].icon)
                      }}
                      className="sr-only"
                    />
                    {ACCOUNT_TYPES[key].label}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
        />

        <Controller
          control={form.control}
          name="initialBalanceCents"
          render={({ field }) => (
            <Field data-invalid={!!errors.initialBalanceCents}>
              <FieldLabel htmlFor="account-balance">{balanceLabel}</FieldLabel>
              <MoneyInput
                id="account-balance"
                value={BigInt(field.value ?? 0)}
                onValueChange={field.onChange}
                onBlur={field.onBlur}
                allowNegative
              />
              <FieldDescription>
                Quanto tem nela hoje. Se estiver no negativo (cheque especial), toque no botão ao
                lado.
              </FieldDescription>
              <FieldError>{errors.initialBalanceCents?.message}</FieldError>
            </Field>
          )}
        />

        <Controller
          control={form.control}
          name="icon"
          render={({ field }) => (
            <IconPicker
              name="account-icon"
              value={field.value}
              options={ACCOUNT_ICON_KEYS}
              onChange={(v) => {
                setIconTouched(true)
                field.onChange(v)
              }}
            />
          )}
        />
        <Controller
          control={form.control}
          name="color"
          render={({ field }) => (
            <ColorPicker
              name="account-color"
              value={Number(field.value)}
              onChange={field.onChange}
            />
          )}
        />

        <Controller
          control={form.control}
          name="includeInTotal"
          render={({ field }) => (
            <div className="flex items-start gap-2.5">
              <Checkbox
                id="account-include"
                checked={field.value}
                onCheckedChange={(v) => field.onChange(v === true)}
                className="mt-0.5"
              />
              <div>
                <FieldLabel htmlFor="account-include" className="font-normal">
                  Somar no saldo total
                </FieldLabel>
                <p className="text-sm text-muted-foreground">
                  Desmarque para contas que você não mexe no dia a dia, como investimentos.
                </p>
              </div>
            </div>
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
