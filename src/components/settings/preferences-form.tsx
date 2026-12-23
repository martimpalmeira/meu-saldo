"use client"

import { useState } from "react"
import { toast } from "sonner"
import { FormAlert } from "@/components/auth/form-alert"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { BRAZIL_TIMEZONES, otherTimezones } from "@/lib/catalog/timezones"
import { cn } from "@/lib/utils"
import { callAction } from "@/lib/offline/call-action"
import { updatePreferencesAction } from "@/server/actions/profile"

const WEEK_STARTS = [
  { value: 0, label: "Domingo" },
  { value: 1, label: "Segunda-feira" },
] as const

export function PreferencesForm({
  timezone: initialTimezone,
  weekStartsOn: initialWeek,
}: {
  timezone: string
  weekStartsOn: number
}) {
  const [timezone, setTimezone] = useState(initialTimezone)
  const [weekStartsOn, setWeekStartsOn] = useState(initialWeek === 1 ? 1 : 0)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const others = otherTimezones()
  const dirty = timezone !== initialTimezone || weekStartsOn !== initialWeek

  return (
    <form
      className="space-y-5"
      onSubmit={async (e) => {
        e.preventDefault()
        setPending(true)
        setError(null)
        const result = await callAction(updatePreferencesAction({ timezone, weekStartsOn }))
        setPending(false)
        if (!result.ok) {
          setError(result.error)
          return
        }
        toast.success("Preferências salvas.")
      }}
    >
      {error ? <FormAlert>{error}</FormAlert> : null}
      <Field className="max-w-md">
        <FieldLabel htmlFor="timezone">Fuso horário</FieldLabel>
        <Select value={timezone} onValueChange={setTimezone}>
          <SelectTrigger id="timezone" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="max-h-72">
            <SelectGroup>
              <SelectLabel>Brasil</SelectLabel>
              {BRAZIL_TIMEZONES.map((tz) => (
                <SelectItem key={tz.value} value={tz.value}>
                  {tz.label}
                </SelectItem>
              ))}
            </SelectGroup>
            <SelectGroup>
              <SelectLabel>Outros lugares</SelectLabel>
              {others.map((tz) => (
                <SelectItem key={tz} value={tz}>
                  {tz.replaceAll("_", " ")}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
        <FieldDescription>
          Define quando começa e termina cada dia e cada mês nos relatórios.
        </FieldDescription>
      </Field>

      <fieldset className="min-w-0">
        <legend className="mb-2 text-sm font-medium">A semana começa no</legend>
        <div className="inline-flex rounded-lg border bg-muted p-1">
          {WEEK_STARTS.map((opt) => (
            <label
              key={opt.value}
              className={cn(
                "inline-flex h-9 cursor-pointer items-center rounded-md px-3 text-sm font-medium text-muted-foreground has-focus-visible:outline-2 has-focus-visible:outline-ring",
                weekStartsOn === opt.value && "bg-card text-foreground shadow-soft",
              )}
            >
              <input
                type="radio"
                name="week-starts-on"
                value={opt.value}
                checked={weekStartsOn === opt.value}
                onChange={() => setWeekStartsOn(opt.value)}
                className="sr-only"
              />
              {opt.label}
            </label>
          ))}
        </div>
      </fieldset>

      <Button type="submit" disabled={pending || !dirty}>
        {pending ? "Salvando..." : "Salvar preferências"}
      </Button>
    </form>
  )
}
