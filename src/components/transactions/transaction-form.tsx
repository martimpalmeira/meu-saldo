"use client"

import { ChevronDown, Trash2 } from "lucide-react"
import Link from "next/link"
import { useId, useMemo, useState } from "react"
import { toast } from "sonner"
import { FormAlert } from "@/components/auth/form-alert"
import { MoneyInput } from "@/components/forms/money-input"
import { IconChip } from "@/components/shared/icon-chip"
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
import { addDays } from "@/lib/dates"
import { cn } from "@/lib/utils"
import { transactionInputSchema } from "@/lib/validators/transactions"
import {
  createTransactionAction,
  deleteTransactionsAction,
  type TransactionFormData,
  updateTransactionAction,
} from "@/server/actions/transactions"
import { toastCreated, toastDeleted } from "./undo-toast"

export type TransactionKind = "expense" | "income" | "transfer"

/** Values of the form; `id` is set when editing. */
export type TransactionDraft = {
  id?: string
  type: TransactionKind
  amountCents: bigint
  date: string
  description: string
  notes: string
  tags: string[]
  status: "paid" | "pending"
  categoryId: string | null
  accountId: string | null
  fromAccountId: string | null
  toAccountId: string | null
}

const TYPES: { value: TransactionKind; label: string }[] = [
  { value: "expense", label: "Despesa" },
  { value: "income", label: "Receita" },
  { value: "transfer", label: "Transferência" },
]

const AMOUNT_LABEL: Record<TransactionKind, string> = {
  expense: "Quanto você gastou?",
  income: "Quanto você recebeu?",
  transfer: "Quanto você transferiu?",
}

const PAID_LABEL: Record<TransactionKind, [string, string]> = {
  expense: ["Já paguei", "Vou pagar"],
  income: ["Já recebi", "Vou receber"],
  transfer: ["Já fiz", "Agendada"],
}

const SUCCESS: Record<TransactionKind, string> = {
  expense: "Despesa registrada!",
  income: "Receita registrada!",
  transfer: "Transferência registrada!",
}

type Errors = Partial<Record<string, string>>

function normalize(text: string) {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("pt-BR")
    .trim()
}

/** Segmented control built on native radios (arrow keys work). */
function Segmented<T extends string>({
  name,
  legend,
  value,
  options,
  onChange,
  className,
}: {
  name: string
  legend: string
  value: T
  options: { value: T; label: string }[]
  onChange: (value: T) => void
  className?: string
}) {
  return (
    <fieldset className={cn("min-w-0", className)}>
      <legend className="sr-only">{legend}</legend>
      <div className="grid auto-cols-fr grid-flow-col gap-1 rounded-lg border bg-muted p-1">
        {options.map((opt) => (
          <label
            key={opt.value}
            className={cn(
              "flex h-9 cursor-pointer items-center justify-center rounded-md px-2 text-sm font-medium text-muted-foreground transition-colors has-focus-visible:outline-2 has-focus-visible:outline-ring",
              value === opt.value && "bg-card text-foreground shadow-soft",
            )}
          >
            <input
              type="radio"
              name={name}
              value={opt.value}
              checked={value === opt.value}
              onChange={() => onChange(opt.value)}
              className="sr-only"
            />
            {opt.label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

export function TransactionForm({
  data,
  initial,
  onDone,
}: {
  data: TransactionFormData
  initial: TransactionDraft
  onDone: () => void
}) {
  const uid = useId()
  const editing = Boolean(initial.id)
  const [draft, setDraft] = useState<TransactionDraft>(initial)
  const [statusTouched, setStatusTouched] = useState(editing)
  const [categoryTouched, setCategoryTouched] = useState(editing)
  const [showDetails, setShowDetails] = useState(Boolean(initial.notes) || initial.tags.length > 0)
  const [tagText, setTagText] = useState("")
  const [errors, setErrors] = useState<Errors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  const set = <K extends keyof TransactionDraft>(key: K, value: TransactionDraft[K]) =>
    setDraft((d) => ({ ...d, [key]: value }))

  // Archived items stay visible only when the transaction already uses them.
  const accounts = data.accounts.filter(
    (a) =>
      !a.archived ||
      a.id === initial.accountId ||
      a.id === initial.fromAccountId ||
      a.id === initial.toAccountId,
  )
  const kind = draft.type === "income" ? "income" : "expense"
  const categories = data.categories.filter(
    (c) => c.kind === kind && (!c.archived || c.id === initial.categoryId),
  )
  const parents = categories.filter((c) => !c.parentId)
  const selected = categories.find((c) => c.id === draft.categoryId)
  const selectedParentId = selected?.parentId ?? selected?.id ?? null
  const children = categories.filter((c) => c.parentId && c.parentId === selectedParentId)

  const suggestions = useMemo(
    () => data.suggestions.filter((s) => s.type === kind),
    [data.suggestions, kind],
  )

  function changeType(type: TransactionKind) {
    setDraft((d) => {
      const sameKind = (type === "income") === (d.type === "income")
      return {
        ...d,
        type,
        categoryId: type !== "transfer" && sameKind ? d.categoryId : null,
        fromAccountId: d.fromAccountId ?? d.accountId,
      }
    })
    setErrors({})
  }

  function changeDate(date: string) {
    setDraft((d) => ({
      ...d,
      date,
      status: statusTouched || !date ? d.status : date > data.today ? "pending" : "paid",
    }))
  }

  function changeDescription(description: string) {
    set("description", description)
    if (categoryTouched || draft.type === "transfer") return
    const match = suggestions.find((s) => normalize(s.description) === normalize(description))
    if (match && categories.some((c) => c.id === match.categoryId && !c.archived)) {
      set("categoryId", match.categoryId)
    }
  }

  function addTag(raw: string) {
    const tag = raw.replace(/^#+/, "").trim()
    if (!tag) return
    if (draft.tags.some((t) => t.toLocaleLowerCase("pt-BR") === tag.toLocaleLowerCase("pt-BR")))
      return
    set("tags", [...draft.tags, tag].slice(0, 10))
    setTagText("")
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setFormError(null)
    const tags = tagText.trim() ? [...draft.tags, tagText.trim()] : draft.tags
    const common = {
      amountCents: draft.amountCents,
      date: draft.date,
      description: draft.description,
      notes: draft.notes,
      tags,
      status: draft.status,
    }
    const input =
      draft.type === "transfer"
        ? {
            type: draft.type,
            ...common,
            fromAccountId: draft.fromAccountId ?? "",
            toAccountId: draft.toAccountId ?? "",
          }
        : {
            type: draft.type,
            ...common,
            categoryId: draft.categoryId ?? "",
            accountId: draft.accountId ?? "",
          }
    const parsed = transactionInputSchema.safeParse(input)
    if (!parsed.success) {
      const next: Errors = {}
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "form")
        next[key] ??= issue.message
      }
      setErrors(next)
      return
    }
    setErrors({})
    setPending(true)
    const result = draft.id
      ? await updateTransactionAction({ id: draft.id, values: parsed.data })
      : await createTransactionAction(parsed.data)
    setPending(false)
    if (!result.ok) {
      setFormError(result.error)
      return
    }
    onDone()
    if (draft.id) toast.success("Alterações salvas.")
    else toastCreated(result.data.ids, SUCCESS[draft.type])
  }

  async function remove() {
    if (!draft.id) return
    setPending(true)
    const result = await deleteTransactionsAction({ ids: [draft.id] })
    setPending(false)
    if (!result.ok) {
      setFormError(result.error)
      return
    }
    onDone()
    toastDeleted(result.data.ids)
  }

  if (data.accounts.filter((a) => !a.archived).length === 0 && !editing) {
    return (
      <div className="space-y-4 py-4 text-center">
        <p className="text-muted-foreground">
          Para registrar um lançamento, cadastre antes uma conta (pode ser a sua carteira).
        </p>
        <Button asChild onClick={onDone}>
          <Link href="/contas">Cadastrar uma conta</Link>
        </Button>
      </div>
    )
  }

  const [paidLabel, pendingLabel] = PAID_LABEL[draft.type]
  const accountSelect = (
    key: "accountId" | "fromAccountId" | "toAccountId",
    label: string,
    placeholder: string,
  ) => (
    <div className="min-w-0 space-y-2">
      <Label htmlFor={`${uid}-${key}`}>{label}</Label>
      <Select value={draft[key] ?? ""} onValueChange={(v) => set(key, v)}>
        <SelectTrigger id={`${uid}-${key}`} className="w-full" aria-invalid={Boolean(errors[key])}>
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {accounts.map((a) => (
            <SelectItem key={a.id} value={a.id}>
              {a.name}
              {a.archived ? " (arquivada)" : ""}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {errors[key] ? <FieldError>{errors[key]}</FieldError> : null}
    </div>
  )

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      {formError ? <FormAlert>{formError}</FormAlert> : null}

      <Segmented
        name={`${uid}-type`}
        legend="Tipo de lançamento"
        value={draft.type}
        options={TYPES}
        onChange={changeType}
      />

      <div className="space-y-2">
        <Label htmlFor={`${uid}-amount`}>{AMOUNT_LABEL[draft.type]}</Label>
        <MoneyInput
          id={`${uid}-amount`}
          value={draft.amountCents}
          onValueChange={(v) => set("amountCents", v < 0n ? -v : v)}
          autoFocus
          aria-invalid={Boolean(errors.amountCents)}
          className="h-12 text-2xl font-semibold"
        />
        {errors.amountCents ? <FieldError>{errors.amountCents}</FieldError> : null}
      </div>

      {draft.type !== "transfer" ? (
        <fieldset className="min-w-0 space-y-2">
          <legend className="mb-2 text-sm font-medium">Categoria</legend>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {parents.map((c) => {
              const checked = selectedParentId === c.id
              return (
                <label
                  key={c.id}
                  className={cn(
                    "flex min-h-18 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border bg-card p-2 text-center text-xs font-medium transition-colors hover:bg-accent has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
                    checked && "border-primary bg-primary-soft text-primary-soft-foreground",
                  )}
                >
                  <input
                    type="radio"
                    name={`${uid}-category`}
                    value={c.id}
                    checked={checked}
                    onChange={() => {
                      setCategoryTouched(true)
                      set("categoryId", c.id)
                    }}
                    className="sr-only"
                  />
                  <IconChip icon={c.icon} color={c.color} size="sm" />
                  <span className="line-clamp-2 leading-tight">{c.name}</span>
                </label>
              )
            })}
          </div>
          {children.length > 0 ? (
            <div className="space-y-1.5 pt-1">
              <p className="text-xs text-muted-foreground" id={`${uid}-sub`}>
                Quer detalhar? (opcional)
              </p>
              <div className="flex flex-wrap gap-1.5" role="group" aria-labelledby={`${uid}-sub`}>
                {children.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    aria-pressed={draft.categoryId === c.id}
                    onClick={() => {
                      setCategoryTouched(true)
                      set("categoryId", draft.categoryId === c.id ? c.parentId : c.id)
                    }}
                    className={cn(
                      "h-9 rounded-full border px-3 text-sm transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                      draft.categoryId === c.id &&
                        "border-primary bg-primary-soft text-primary-soft-foreground",
                    )}
                  >
                    {c.name}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
          {errors.categoryId ? <FieldError>{errors.categoryId}</FieldError> : null}
        </fieldset>
      ) : null}

      <div className="space-y-2">
        <Label htmlFor={`${uid}-description`}>
          Descrição <span className="font-normal text-muted-foreground">(opcional)</span>
        </Label>
        <Input
          id={`${uid}-description`}
          value={draft.description}
          onChange={(e) => changeDescription(e.target.value)}
          list={draft.type === "transfer" ? undefined : `${uid}-suggestions`}
          autoComplete="off"
          maxLength={120}
          placeholder={
            draft.type === "transfer" ? "Ex.: Guardar para a reserva" : "Ex.: Mercado do bairro"
          }
        />
        <datalist id={`${uid}-suggestions`}>
          {suggestions.slice(0, 100).map((s) => (
            <option key={`${s.type}-${s.description}`} value={s.description} />
          ))}
        </datalist>
        {errors.description ? <FieldError>{errors.description}</FieldError> : null}
      </div>

      <div className="space-y-2">
        <Label htmlFor={`${uid}-date`}>Data</Label>
        <div className="flex flex-wrap items-center gap-2">
          {[
            { label: "Hoje", value: data.today },
            { label: "Ontem", value: addDays(data.today, -1) },
          ].map((d) => (
            <Button
              key={d.label}
              type="button"
              variant={draft.date === d.value ? "default" : "outline"}
              aria-pressed={draft.date === d.value}
              onClick={() => changeDate(d.value)}
            >
              {d.label}
            </Button>
          ))}
          <Input
            id={`${uid}-date`}
            type="date"
            value={draft.date}
            onChange={(e) => changeDate(e.target.value)}
            className="w-auto min-w-40 flex-1"
            aria-invalid={Boolean(errors.date)}
          />
        </div>
        {errors.date ? <FieldError>{errors.date}</FieldError> : null}
      </div>

      {draft.type === "transfer" ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {accountSelect("fromAccountId", "Sai de", "Escolha a conta")}
          {accountSelect("toAccountId", "Vai para", "Escolha a conta")}
        </div>
      ) : (
        accountSelect(
          "accountId",
          draft.type === "income" ? "Entrou em" : "Saiu de",
          "Escolha a conta",
        )
      )}

      <Segmented
        name={`${uid}-status`}
        legend="Situação"
        value={draft.status}
        options={[
          { value: "paid", label: paidLabel },
          { value: "pending", label: pendingLabel },
        ]}
        onChange={(v) => {
          setStatusTouched(true)
          set("status", v)
        }}
      />

      <div>
        <Button
          type="button"
          variant="ghost"
          className="-ml-2 px-2"
          aria-expanded={showDetails}
          onClick={() => setShowDetails((v) => !v)}
        >
          <ChevronDown
            aria-hidden
            className={cn("transition-transform", showDetails && "rotate-180")}
          />
          Mais detalhes
        </Button>
        {showDetails ? (
          <div className="mt-3 space-y-4">
            <div className="space-y-2">
              <Label htmlFor={`${uid}-notes`}>Observações</Label>
              <textarea
                id={`${uid}-notes`}
                value={draft.notes}
                onChange={(e) => set("notes", e.target.value)}
                maxLength={500}
                rows={3}
                className="w-full min-w-0 rounded-lg border border-input bg-card px-3 py-2 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm"
              />
              {errors.notes ? <FieldError>{errors.notes}</FieldError> : null}
            </div>
            <div className="space-y-2">
              <Label htmlFor={`${uid}-tags`}>Etiquetas</Label>
              {draft.tags.length > 0 ? (
                <ul className="flex flex-wrap gap-1.5" aria-label="Etiquetas adicionadas">
                  {draft.tags.map((t) => (
                    <li key={t}>
                      <button
                        type="button"
                        onClick={() =>
                          set(
                            "tags",
                            draft.tags.filter((x) => x !== t),
                          )
                        }
                        className="h-8 rounded-full bg-muted px-3 text-sm hover:bg-accent"
                        aria-label={`Remover etiqueta ${t}`}
                      >
                        #{t} ×
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
              <Input
                id={`${uid}-tags`}
                value={tagText}
                onChange={(e) => {
                  const v = e.target.value
                  if (v.endsWith(",")) addTag(v.slice(0, -1))
                  else setTagText(v)
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && tagText.trim()) {
                    e.preventDefault()
                    addTag(tagText)
                  }
                }}
                placeholder="Ex.: viagem, presente"
                maxLength={30}
              />
              <p className="text-xs text-muted-foreground">
                Use para agrupar lançamentos (ex.: uma viagem). Separe com vírgula.
              </p>
              {errors.tags ? <FieldError>{errors.tags}</FieldError> : null}
            </div>
          </div>
        ) : null}
      </div>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
        {editing ? (
          <Button
            type="button"
            variant="ghost"
            className="text-destructive sm:mr-auto"
            disabled={pending}
            onClick={remove}
          >
            <Trash2 aria-hidden data-icon="inline-start" />
            Excluir
          </Button>
        ) : null}
        <Button type="submit" size="lg" className="sm:ml-auto sm:min-w-40" disabled={pending}>
          {pending ? "Salvando..." : editing ? "Salvar alterações" : "Salvar"}
        </Button>
      </div>
    </form>
  )
}
