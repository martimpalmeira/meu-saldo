"use client"

import { ChevronDown, Repeat, Trash2 } from "lucide-react"
import Link from "next/link"
import { useId, useMemo, useState } from "react"
import { toast } from "sonner"
import { FormAlert } from "@/components/auth/form-alert"
import { MoneyInput } from "@/components/forms/money-input"
import { IconChip } from "@/components/shared/icon-chip"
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
import { addDays, formatShortDate } from "@/lib/dates"
import { invoiceForPurchase, invoiceLabel } from "@/lib/invoice"
import { formatCents, splitInstallments } from "@/lib/money"
import { describeSchedule, nextOnOrAfter, REPEAT_PRESETS } from "@/lib/recurrence"
import { cn } from "@/lib/utils"
import {
  type InstallmentScope,
  MAX_INSTALLMENTS,
  type TransactionInput,
  transactionInputSchema,
} from "@/lib/validators/transactions"
import { callAction } from "@/lib/offline/call-action"
import { deleteTransactionsAction, updateTransactionAction } from "@/server/actions/transactions"
import type { TransactionFormData } from "@/server/data/transaction-form"
import { InstallmentScopeDialog } from "./installment-scope-dialog"
import { toastDeleted } from "./undo-toast"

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
  /** Expenses only: bought on this card instead of paid from an account. */
  creditCardId: string | null
  installments: number
  fromAccountId: string | null
  toAccountId: string | null
  /** Set when editing one installment of a purchase. */
  installment?: { number: number; total: number } | null
  /** Invoice payments are changed on the card screen; here they can only be deleted. */
  paymentLocked?: boolean
  /** New expense/income: key of a REPEAT_PRESETS entry, or "none". */
  repeat?: string
  repeatEndDate?: string
  autoMarkAsPaid?: boolean
  /** Set when editing an occurrence of a recurring rule. */
  recurrence?: { label: string } | null
}

const INSTALLMENT_OPTIONS = Array.from({ length: MAX_INSTALLMENTS }, (_, i) => i + 1)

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
  onCreate,
  onDone,
}: {
  data: TransactionFormData
  initial: TransactionDraft
  /** Saves a new transaction (or keeps it for later). Returns the error to show, or null. */
  onCreate: (values: TransactionInput) => Promise<string | null>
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
  const [scopeAction, setScopeAction] = useState<
    { kind: "save"; values: TransactionInput } | { kind: "delete" } | null
  >(null)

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
  const cards = data.cards.filter((c) => !c.archived || c.id === initial.creditCardId)
  const onCard = draft.type === "expense" && draft.creditCardId !== null
  const card = onCard ? data.cards.find((c) => c.id === draft.creditCardId) : undefined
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

  /** Account or card of an expense: one select, values "a:<id>" or "c:<id>". */
  function changeSource(value: string) {
    const [prefix, id] = [value.slice(0, 2), value.slice(2)]
    setDraft((d) =>
      prefix === "c:"
        ? { ...d, creditCardId: id, status: "paid" }
        : { ...d, accountId: id, creditCardId: null, installments: 1 },
    )
  }

  const preset = REPEAT_PRESETS.find((p) => p.key === draft.repeat)
  const canRepeat = !editing && draft.type !== "transfer" && !(onCard && draft.installments > 1)
  const repeating = canRepeat && preset !== undefined

  async function save(values: TransactionInput, scope: InstallmentScope = "single") {
    setPending(true)
    let error: string | null
    try {
      if (draft.id) {
        const result = await callAction(updateTransactionAction({ id: draft.id, values, scope }))
        error = result.ok ? null : result.error
      } else {
        error = await onCreate(values)
      }
    } finally {
      setPending(false)
    }
    if (error) {
      setFormError(error)
      return
    }
    onDone()
    if (draft.id) toast.success("Alterações salvas.")
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setFormError(null)
    const tags = tagText.trim() ? [...draft.tags, tagText.trim()] : draft.tags
    const repeat = repeating
      ? {
          frequency: preset.frequency,
          interval: preset.interval,
          endDate: draft.repeatEndDate || null,
          autoMarkAsPaid: onCard ? true : Boolean(draft.autoMarkAsPaid),
        }
      : null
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
        : draft.type === "expense"
          ? {
              type: draft.type,
              ...common,
              categoryId: draft.categoryId ?? "",
              accountId: onCard ? null : (draft.accountId ?? ""),
              creditCardId: onCard ? draft.creditCardId : null,
              installments: onCard && !draft.installment ? draft.installments : 1,
              repeat,
            }
          : {
              type: draft.type,
              ...common,
              categoryId: draft.categoryId ?? "",
              accountId: draft.accountId ?? "",
              repeat,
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
    if (draft.installment || draft.recurrence) setScopeAction({ kind: "save", values: parsed.data })
    else await save(parsed.data)
  }

  async function remove(scope: InstallmentScope = "single") {
    if (!draft.id) return
    setPending(true)
    const result = await callAction(deleteTransactionsAction({ ids: [draft.id], scope }))
    setPending(false)
    if (!result.ok) {
      setFormError(result.error)
      return
    }
    onDone()
    toastDeleted(result.data.ids)
  }

  const scopeDialog = (
    <InstallmentScopeDialog
      action={scopeAction?.kind ?? null}
      target={
        draft.recurrence
          ? { kind: "recurrence", label: draft.recurrence.label }
          : {
              kind: "installment",
              number: draft.installment?.number ?? 1,
              total: draft.installment?.total ?? 1,
            }
      }
      onCancel={() => setScopeAction(null)}
      onChoose={(scope) => {
        const action = scopeAction
        setScopeAction(null)
        if (action?.kind === "save") void save(action.values, scope)
        else if (action?.kind === "delete") void remove(scope)
      }}
    />
  )
  const askRemove = () =>
    draft.installment || draft.recurrence ? setScopeAction({ kind: "delete" }) : remove()

  if (initial.paymentLocked) {
    return (
      <div className="space-y-4">
        {formError ? <FormAlert>{formError}</FormAlert> : null}
        <p className="text-muted-foreground">
          Este lançamento é um pagamento de fatura de cartão. Para mudar o valor ou a conta,
          exclua-o e pague de novo na tela do cartão.
        </p>
        <div className="flex justify-end">
          <Button
            variant="ghost"
            className="text-destructive"
            disabled={pending}
            onClick={() => remove()}
          >
            <Trash2 aria-hidden data-icon="inline-start" />
            Excluir pagamento
          </Button>
        </div>
      </div>
    )
  }

  if (
    data.accounts.filter((a) => !a.archived).length === 0 &&
    data.cards.filter((c) => !c.archived).length === 0 &&
    !editing
  ) {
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
      ) : draft.type === "income" || cards.length === 0 ? (
        accountSelect(
          "accountId",
          draft.type === "income" ? "Entrou em" : "Saiu de",
          "Escolha a conta",
        )
      ) : (
        <div className="space-y-4">
          <div className="min-w-0 space-y-2">
            <Label htmlFor={`${uid}-source`}>Pagou com</Label>
            <Select
              value={
                onCard ? `c:${draft.creditCardId}` : draft.accountId ? `a:${draft.accountId}` : ""
              }
              onValueChange={changeSource}
              disabled={Boolean(draft.installment)}
            >
              <SelectTrigger
                id={`${uid}-source`}
                className="w-full"
                aria-invalid={Boolean(errors.accountId)}
              >
                <SelectValue placeholder="Escolha a conta ou o cartão" />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectLabel>Contas</SelectLabel>
                  {accounts.map((a) => (
                    <SelectItem key={a.id} value={`a:${a.id}`}>
                      {a.name}
                      {a.archived ? " (arquivada)" : ""}
                    </SelectItem>
                  ))}
                </SelectGroup>
                <SelectGroup>
                  <SelectLabel>Cartões de crédito</SelectLabel>
                  {cards.map((c) => (
                    <SelectItem key={c.id} value={`c:${c.id}`}>
                      {c.name}
                      {c.archived ? " (arquivado)" : ""}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
            {errors.accountId ? <FieldError>{errors.accountId}</FieldError> : null}
          </div>
          {card ? (
            draft.installment ? (
              <p className="rounded-lg bg-muted px-3 py-2 text-sm">
                Parcela {draft.installment.number} de {draft.installment.total}. O valor acima é o
                desta parcela.
              </p>
            ) : repeating ? null : (
              <div className="min-w-0 space-y-2">
                <Label htmlFor={`${uid}-installments`}>Parcelas</Label>
                <Select
                  value={String(draft.installments)}
                  onValueChange={(v) => set("installments", Number(v))}
                >
                  <SelectTrigger
                    id={`${uid}-installments`}
                    className="w-full"
                    aria-invalid={Boolean(errors.installments)}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="max-h-64">
                    {INSTALLMENT_OPTIONS.map((n) => (
                      <SelectItem key={n} value={String(n)}>
                        {n === 1 ? "À vista" : `${n}x`}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {errors.installments ? <FieldError>{errors.installments}</FieldError> : null}
                <InvoiceHint
                  card={card}
                  date={draft.date}
                  amountCents={draft.amountCents}
                  installments={draft.installments}
                />
              </div>
            )
          ) : null}
        </div>
      )}

      {draft.recurrence ? (
        <p className="flex items-center gap-2 rounded-lg bg-muted px-3 py-2 text-sm">
          <Repeat aria-hidden className="size-4 shrink-0 text-muted-foreground" />
          Lançamento recorrente: {draft.recurrence.label.toLocaleLowerCase("pt-BR")}.
        </p>
      ) : null}

      {canRepeat ? (
        <div className="space-y-3">
          <div className="min-w-0 space-y-2">
            <Label htmlFor={`${uid}-repeat`}>Repetir</Label>
            <Select value={draft.repeat ?? "none"} onValueChange={(v) => set("repeat", v)}>
              <SelectTrigger id={`${uid}-repeat`} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Não repete</SelectItem>
                {REPEAT_PRESETS.map((p) => (
                  <SelectItem key={p.key} value={p.key}>
                    {p.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {errors.repeat ? <FieldError>{errors.repeat}</FieldError> : null}
          </div>
          {repeating && draft.date ? (
            <div className="space-y-3 rounded-lg bg-muted px-3 py-3">
              <p className="text-sm" aria-live="polite">
                {describeSchedule({ ...preset, startDate: draft.date })}.{" "}
                <RepeatHint
                  next={
                    nextOnOrAfter(
                      { ...preset, startDate: draft.date, endDate: draft.repeatEndDate || null },
                      addDays(draft.date, 1),
                    ) ?? null
                  }
                  today={data.today}
                />
              </p>
              <div className="space-y-2">
                <Label htmlFor={`${uid}-repeat-end`}>
                  Até quando? <span className="font-normal text-muted-foreground">(opcional)</span>
                </Label>
                <Input
                  id={`${uid}-repeat-end`}
                  type="date"
                  value={draft.repeatEndDate ?? ""}
                  min={draft.date}
                  onChange={(e) => set("repeatEndDate", e.target.value)}
                  className="bg-card"
                />
              </div>
              {onCard ? null : (
                <label className="flex items-start gap-2 text-sm">
                  <Checkbox
                    checked={Boolean(draft.autoMarkAsPaid)}
                    onCheckedChange={(v) => set("autoMarkAsPaid", v === true)}
                    className="mt-0.5"
                  />
                  <span>
                    Marcar os próximos como {draft.type === "income" ? "recebidos" : "pagos"}{" "}
                    sozinhos (ex.: débito automático)
                  </span>
                </label>
              )}
            </div>
          ) : null}
        </div>
      ) : null}

      {onCard ? null : (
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
      )}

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
            onClick={askRemove}
          >
            <Trash2 aria-hidden data-icon="inline-start" />
            Excluir
          </Button>
        ) : null}
        <Button type="submit" size="lg" className="sm:ml-auto sm:min-w-40" disabled={pending}>
          {pending ? "Salvando..." : editing ? "Salvar alterações" : "Salvar"}
        </Button>
      </div>
      {scopeDialog}
    </form>
  )
}

/** When the next occurrences come in: now (dates already past) or on their own date. */
function RepeatHint({ next, today }: { next: string | null; today: string }) {
  if (!next) return <>Só este lançamento cabe até a data final.</>
  if (next <= today) {
    return (
      <>
        Os que já passaram (desde {formatShortDate(next)}) entram agora; os próximos, sozinhos na
        data certa.
      </>
    )
  }
  return <>O próximo entra sozinho em {formatShortDate(next)}.</>
}

/** "Entra na fatura de maio (vence 05/05)" and the value of each installment. */
function InvoiceHint({
  card,
  date,
  amountCents,
  installments,
}: {
  card: { closingDay: number; dueDay: number }
  date: string
  amountCents: bigint
  installments: number
}) {
  if (!date) return null
  const first = invoiceForPurchase(card, date)
  const parts =
    installments > 1 && amountCents >= BigInt(installments)
      ? splitInstallments(amountCents, installments)
      : null
  return (
    <p className="text-sm text-muted-foreground" aria-live="polite">
      {parts ? (
        <>
          {installments}x de <span className="money">{formatCents(parts[1]!)}</span>
          {parts[0] !== parts[1] ? (
            <>
              {" "}
              (a 1ª de <span className="money">{formatCents(parts[0]!)}</span>)
            </>
          ) : null}
          .{" "}
        </>
      ) : null}
      {installments > 1 ? "A 1ª parcela entra" : "Entra"} na{" "}
      {invoiceLabel(first.referenceMonth).toLocaleLowerCase("pt-BR")}, que vence em{" "}
      {formatShortDate(first.dueDate)}.
    </p>
  )
}
