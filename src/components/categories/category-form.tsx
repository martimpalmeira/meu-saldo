"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { useState } from "react"
import { Controller, useForm, useWatch } from "react-hook-form"
import type { z } from "zod"
import { FormAlert } from "@/components/auth/form-alert"
import { ColorPicker } from "@/components/forms/color-picker"
import { IconPicker } from "@/components/forms/icon-picker"
import { IconChip } from "@/components/shared/icon-chip"
import { Button } from "@/components/ui/button"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { BUDGET_GROUPS, type BudgetGroupKey } from "@/lib/catalog/labels"
import { callAction } from "@/lib/offline/call-action"
import { cn } from "@/lib/utils"
import { categorySchema } from "@/lib/validators/finance"
import type { ActionResult } from "@/server/actions/result"

export type CategoryFormValues = z.input<typeof categorySchema>
type Output = z.output<typeof categorySchema>

const NO_PARENT = "none"

export function CategoryForm({
  defaultValues,
  parents,
  submitLabel,
  onSubmit,
  onDone,
}: {
  defaultValues: CategoryFormValues
  /** Main categories of the same kind that can receive this one as a subcategory. */
  parents: { id: string; name: string }[]
  submitLabel: string
  onSubmit: (values: Output) => Promise<ActionResult<unknown>>
  onDone: () => void
}) {
  const [formError, setFormError] = useState<string | null>(null)
  const form = useForm<CategoryFormValues, unknown, Output>({
    resolver: zodResolver(categorySchema),
    defaultValues,
    mode: "onTouched",
  })
  const { errors, isSubmitting } = form.formState
  const [name, icon, color] = useWatch({ control: form.control, name: ["name", "icon", "color"] })
  const isExpense = defaultValues.kind === "expense"

  const submit = form.handleSubmit(async (values) => {
    setFormError(null)
    const result = await callAction(onSubmit(values))
    if (!result.ok) {
      setFormError(result.error)
      return
    }
    onDone()
  })

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      {formError ? <FormAlert>{formError}</FormAlert> : null}
      <div className="flex items-center gap-3 rounded-xl border bg-muted/40 p-3" aria-hidden>
        <IconChip icon={icon} color={Number(color)} />
        <p className="truncate font-medium">{name || "Nova categoria"}</p>
      </div>

      <FieldGroup>
        <Field data-invalid={!!errors.name}>
          <FieldLabel htmlFor="category-name">Nome</FieldLabel>
          <Input
            id="category-name"
            autoComplete="off"
            aria-invalid={!!errors.name}
            {...form.register("name")}
          />
          <FieldError>{errors.name?.message}</FieldError>
        </Field>

        {parents.length > 0 ? (
          <Controller
            control={form.control}
            name="parentId"
            render={({ field }) => (
              <Field>
                <FieldLabel htmlFor="category-parent">Fica dentro de</FieldLabel>
                <Select
                  value={field.value ?? NO_PARENT}
                  onValueChange={(v) => field.onChange(v === NO_PARENT ? null : v)}
                >
                  <SelectTrigger id="category-parent" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NO_PARENT}>Nenhuma (é uma categoria principal)</SelectItem>
                    {parents.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            )}
          />
        ) : null}

        {isExpense ? (
          <Controller
            control={form.control}
            name="budgetGroup"
            render={({ field }) => (
              <fieldset className="min-w-0">
                <legend className="mb-1 text-sm font-medium">Tipo de gasto</legend>
                <p className="mb-2 text-sm text-muted-foreground">
                  Usado para comparar seus gastos com a regra 50/30/20.
                </p>
                <div className="grid gap-2 sm:grid-cols-3">
                  {(Object.keys(BUDGET_GROUPS) as BudgetGroupKey[]).map((key) => (
                    <label
                      key={key}
                      title={BUDGET_GROUPS[key].hint}
                      className={cn(
                        "flex min-h-10 cursor-pointer items-center rounded-lg border px-3 py-2 text-sm has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
                        field.value === key &&
                          "border-primary bg-primary-soft text-primary-soft-foreground",
                      )}
                    >
                      <input
                        type="radio"
                        name="category-group"
                        value={key}
                        checked={field.value === key}
                        onChange={() => field.onChange(key)}
                        className="sr-only"
                      />
                      {BUDGET_GROUPS[key].label}
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
          />
        ) : null}

        <Controller
          control={form.control}
          name="icon"
          render={({ field }) => (
            <IconPicker name="category-icon" value={field.value} onChange={field.onChange} />
          )}
        />
        <Controller
          control={form.control}
          name="color"
          render={({ field }) => (
            <ColorPicker
              name="category-color"
              value={Number(field.value)}
              onChange={field.onChange}
            />
          )}
        />
      </FieldGroup>

      <div className="flex justify-end">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Salvando..." : submitLabel}
        </Button>
      </div>
    </form>
  )
}
