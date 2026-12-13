"use client"

import { Trash2 } from "lucide-react"
import { useEffect, useId, useState } from "react"
import { toast } from "sonner"
import { FormAlert } from "@/components/auth/form-alert"
import { ColorPicker } from "@/components/forms/color-picker"
import { IconPicker } from "@/components/forms/icon-picker"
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
import type { IconKey } from "@/lib/catalog/icons"
import { addDays, formatShortDate } from "@/lib/dates"
import { formatCents } from "@/lib/money"
import { cn } from "@/lib/utils"
import { contributionSchema, goalSchema } from "@/lib/validators/planning"
import {
  addContributionAction,
  createGoalAction,
  deleteContributionAction,
  listContributionsAction,
  updateGoalAction,
} from "@/server/actions/planning"
import type { ContributionItem, GoalItem } from "@/server/data/goals"

const GOAL_ICONS: IconKey[] = [
  "piggy",
  "vault",
  "plane",
  "house",
  "car",
  "graduation",
  "heart",
  "gift",
  "laptop",
  "smartphone",
  "umbrella",
  "party",
  "baby",
  "paw",
  "bike",
  "trendingUp",
  "shieldPlus",
  "sparkles",
]

type Errors = Partial<Record<string, string>>
const NONE = "none"

function issues(error: { issues: { path: PropertyKey[]; message: string }[] }) {
  const next: Errors = {}
  for (const issue of error.issues) next[String(issue.path[0] ?? "form")] ??= issue.message
  return next
}

/** Create or edit a goal (spec 7.8). */
export function GoalForm({
  goal,
  accounts,
  onDone,
}: {
  goal: GoalItem | null
  accounts: { id: string; name: string; archived: boolean }[]
  onDone: (achieved: boolean) => void
}) {
  const uid = useId()
  const [name, setName] = useState(goal?.name ?? "")
  const [target, setTarget] = useState(goal?.targetCents ?? 0n)
  const [targetDate, setTargetDate] = useState(goal?.targetDate ?? "")
  const [account, setAccount] = useState(goal?.linkedAccountId ?? NONE)
  const [icon, setIcon] = useState<IconKey>((goal?.icon as IconKey | undefined) ?? "piggy")
  const [color, setColor] = useState(goal?.color ?? 7)
  const [errors, setErrors] = useState<Errors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const usable = accounts.filter((a) => !a.archived || a.id === goal?.linkedAccountId)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setFormError(null)
    const parsed = goalSchema.safeParse({
      name,
      targetCents: target,
      targetDate: targetDate || null,
      icon,
      color,
      linkedAccountId: account === NONE ? null : account,
    })
    if (!parsed.success) {
      setErrors(issues(parsed.error))
      return
    }
    setErrors({})
    setPending(true)
    const result = goal
      ? await updateGoalAction({ ...parsed.data, id: goal.id })
      : await createGoalAction(parsed.data)
    setPending(false)
    if (!result.ok) {
      setFormError(result.error)
      return
    }
    onDone(Boolean(result.data && "achieved" in result.data && result.data.achieved))
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      {formError ? <FormAlert>{formError}</FormAlert> : null}
      <div className="space-y-2">
        <Label htmlFor={`${uid}-name`}>Nome da meta</Label>
        <Input
          id={`${uid}-name`}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Ex.: Reserva de emergência, Viagem"
          maxLength={60}
          aria-invalid={Boolean(errors.name)}
        />
        {errors.name ? <FieldError>{errors.name}</FieldError> : null}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor={`${uid}-target`}>Quanto quer juntar?</Label>
          <MoneyInput
            id={`${uid}-target`}
            value={target}
            onValueChange={(v) => setTarget(v < 0n ? -v : v)}
            aria-invalid={Boolean(errors.targetCents)}
          />
          {errors.targetCents ? <FieldError>{errors.targetCents}</FieldError> : null}
        </div>
        <div className="space-y-2">
          <Label htmlFor={`${uid}-date`}>
            Até quando? <span className="font-normal text-muted-foreground">(opcional)</span>
          </Label>
          <Input
            id={`${uid}-date`}
            type="date"
            value={targetDate}
            onChange={(e) => setTargetDate(e.target.value)}
            aria-invalid={Boolean(errors.targetDate)}
          />
          {errors.targetDate ? <FieldError>{errors.targetDate}</FieldError> : null}
        </div>
      </div>
      {usable.length > 0 ? (
        <div className="space-y-2">
          <Label htmlFor={`${uid}-account`}>
            Onde o dinheiro fica guardado?{" "}
            <span className="font-normal text-muted-foreground">(opcional)</span>
          </Label>
          <Select value={account} onValueChange={setAccount}>
            <SelectTrigger id={`${uid}-account`} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>Não informar</SelectItem>
              {usable.map((a) => (
                <SelectItem key={a.id} value={a.id}>
                  {a.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">
            Só para lembrar. O que você guarda na meta não muda o saldo das contas.
          </p>
        </div>
      ) : null}
      <IconPicker name={`${uid}-icon`} value={icon} onChange={setIcon} options={GOAL_ICONS} />
      <ColorPicker name={`${uid}-color`} value={color} onChange={setColor} />
      <div className="flex justify-end">
        <Button type="submit" size="lg" className="sm:min-w-40" disabled={pending}>
          {pending ? "Salvando..." : goal ? "Salvar alterações" : "Criar meta"}
        </Button>
      </div>
    </form>
  )
}

/** Put money into the goal or take it out. */
export function ContributionForm({
  goal,
  kind,
  today,
  onDone,
}: {
  goal: GoalItem
  kind: "deposit" | "withdraw"
  today: string
  onDone: (achieved: boolean) => void
}) {
  const uid = useId()
  const [amount, setAmount] = useState(0n)
  const [date, setDate] = useState(today)
  const [note, setNote] = useState("")
  const [errors, setErrors] = useState<Errors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const missing = goal.targetCents - goal.savedCents

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setFormError(null)
    const parsed = contributionSchema.safeParse({
      goalId: goal.id,
      kind,
      amountCents: amount,
      date,
      note,
    })
    if (!parsed.success) {
      setErrors(issues(parsed.error))
      return
    }
    setErrors({})
    setPending(true)
    const result = await addContributionAction(parsed.data)
    setPending(false)
    if (!result.ok) setFormError(result.error)
    else onDone(result.data.achieved)
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      {formError ? <FormAlert>{formError}</FormAlert> : null}
      <div className="space-y-2">
        <Label htmlFor={`${uid}-amount`}>
          {kind === "deposit" ? "Quanto vai guardar?" : "Quanto vai retirar?"}
        </Label>
        <MoneyInput
          id={`${uid}-amount`}
          value={amount}
          onValueChange={(v) => setAmount(v < 0n ? -v : v)}
          autoFocus
          aria-invalid={Boolean(errors.amountCents)}
          className="h-12 text-xl font-semibold"
        />
        {errors.amountCents ? <FieldError>{errors.amountCents}</FieldError> : null}
        <p className="text-sm text-muted-foreground">
          {kind === "deposit" ? (
            missing > 0n ? (
              <>
                Faltam <span className="money">{formatCents(missing)}</span> para chegar lá.
              </>
            ) : (
              "Meta já alcançada: o que passar é bônus."
            )
          ) : (
            <>
              Guardado: <span className="money">{formatCents(goal.savedCents)}</span>.
            </>
          )}
        </p>
      </div>
      <div className="space-y-2">
        <Label htmlFor={`${uid}-date`}>Data</Label>
        <div className="flex flex-wrap items-center gap-2">
          {[
            { label: "Hoje", value: today },
            { label: "Ontem", value: addDays(today, -1) },
          ].map((d) => (
            <Button
              key={d.label}
              type="button"
              variant={date === d.value ? "default" : "outline"}
              aria-pressed={date === d.value}
              onClick={() => setDate(d.value)}
            >
              {d.label}
            </Button>
          ))}
          <Input
            id={`${uid}-date`}
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="w-auto min-w-40 flex-1"
          />
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor={`${uid}-note`}>
          Observação <span className="font-normal text-muted-foreground">(opcional)</span>
        </Label>
        <Input
          id={`${uid}-note`}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={120}
          placeholder={kind === "deposit" ? "Ex.: 13º salário" : "Ex.: conserto do carro"}
        />
      </div>
      <div className="flex justify-end">
        <Button type="submit" size="lg" className="sm:min-w-40" disabled={pending}>
          {pending ? "Salvando..." : kind === "deposit" ? "Guardar" : "Retirar"}
        </Button>
      </div>
    </form>
  )
}

/** History of a goal, newest first; a mistaken entry can be removed. */
export function ContributionHistory({ goal }: { goal: GoalItem }) {
  const [items, setItems] = useState<ContributionItem[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let cancelled = false
    listContributionsAction({ goalId: goal.id }).then((result) => {
      if (cancelled) return
      if (result.ok) setItems(result.data)
      else setError(result.error)
    })
    return () => {
      cancelled = true
    }
  }, [goal.id, version])

  if (error) return <FormAlert>{error}</FormAlert>
  if (!items) return <p className="py-6 text-center text-muted-foreground">Carregando...</p>
  if (items.length === 0) {
    return (
      <p className="py-6 text-center text-muted-foreground">
        Nada guardado ainda. Use “Guardar” para registrar o primeiro valor.
      </p>
    )
  }
  return (
    <ul className="divide-y">
      {items.map((c) => {
        const deposit = c.amountCents > 0n
        return (
          <li key={c.id} className="flex items-center gap-3 py-2.5">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">{deposit ? "Guardou" : "Retirou"}</p>
              <p className="truncate text-xs text-muted-foreground">
                {formatShortDate(c.date)}
                {c.note ? ` · ${c.note}` : ""}
              </p>
            </div>
            <span
              className={cn(
                "money text-sm font-semibold whitespace-nowrap",
                deposit ? "text-positive" : "text-negative",
              )}
            >
              {deposit ? "+ " : "− "}
              {formatCents(deposit ? c.amountCents : -c.amountCents)}
            </span>
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Excluir registro de ${formatShortDate(c.date)}`}
              onClick={async () => {
                const result = await deleteContributionAction({ id: c.id })
                if (!result.ok) toast.error(result.error)
                else {
                  toast.success("Registro excluído.")
                  setVersion((v) => v + 1)
                }
              }}
            >
              <Trash2 aria-hidden />
            </Button>
          </li>
        )
      })}
    </ul>
  )
}
