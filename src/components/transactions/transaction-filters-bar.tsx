"use client"

import { ChevronLeft, ChevronRight, Search, SlidersHorizontal, X } from "lucide-react"
import { usePathname, useRouter } from "next/navigation"
import { useEffect, useId, useRef, useState, useTransition } from "react"
import { MoneyInput } from "@/components/forms/money-input"
import { ResponsiveDialog } from "@/components/shared/responsive-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { addMonths, formatMonthLabel, formatShortDate, monthOf } from "@/lib/dates"
import {
  countActiveFilters,
  EMPTY_FILTERS,
  serializeTransactionFilters,
  shiftMonth,
  type TransactionFilters,
} from "@/lib/transaction-filters"
import { cn } from "@/lib/utils"

export type FilterOption = { id: string; name: string; parentId?: string | null; kind?: string }

const upperFirst = (text: string) => text.charAt(0).toLocaleUpperCase("pt-BR") + text.slice(1)

function periodLabel(filters: TransactionFilters) {
  const p = filters.period
  if (p.kind === "all") return "Todo o período"
  if (p.kind === "month") return formatMonthLabel(p.month)
  if (p.from && p.to) return `${formatShortDate(p.from)} a ${formatShortDate(p.to)}`
  if (p.from) return `A partir de ${formatShortDate(p.from)}`
  return `Até ${formatShortDate(p.to!)}`
}

export function useFilterNavigation(today: string) {
  const router = useRouter()
  const pathname = usePathname()
  const [pending, startTransition] = useTransition()
  const apply = (next: TransactionFilters) => {
    const qs = serializeTransactionFilters(next, today)
    startTransition(() => {
      router.replace(`${pathname}${qs ? `?${qs}` : ""}` as never, { scroll: false })
    })
  }
  return { apply, pending }
}

const TYPE_OPTIONS = [
  { value: null, label: "Tudo" },
  { value: "expense", label: "Despesas" },
  { value: "income", label: "Receitas" },
  { value: "transfer", label: "Transferências" },
] as const

export function TransactionFiltersBar({
  filters,
  today,
  accounts,
  cards,
  categories,
  onNavigate,
}: {
  filters: TransactionFilters
  today: string
  accounts: FilterOption[]
  cards: FilterOption[]
  categories: FilterOption[]
  onNavigate: (next: TransactionFilters) => void
}) {
  const uid = useId()
  const [search, setSearch] = useState(filters.search)
  const [dialogOpen, setDialogOpen] = useState(false)
  const latest = useRef(filters)
  useEffect(() => {
    latest.current = filters
  }, [filters])

  useEffect(() => {
    if (search.trim() === latest.current.search) return
    const timer = setTimeout(() => onNavigate({ ...latest.current, search: search.trim() }), 350)
    return () => clearTimeout(timer)
  }, [search, onNavigate])

  const active = countActiveFilters(filters)
  const thisMonth = monthOf(today)

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Mês anterior"
            onClick={() =>
              onNavigate({ ...filters, period: shiftMonth(filters.period, -1, today) })
            }
          >
            <ChevronLeft aria-hidden />
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="min-w-40 font-semibold">
                {upperFirst(periodLabel(filters))}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              <DropdownMenuItem
                onSelect={() =>
                  onNavigate({ ...filters, period: { kind: "month", month: thisMonth } })
                }
              >
                Este mês
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() =>
                  onNavigate({
                    ...filters,
                    period: { kind: "month", month: addMonths(thisMonth, -1) },
                  })
                }
              >
                Mês passado
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => onNavigate({ ...filters, period: { kind: "all" } })}
              >
                Todo o período
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setDialogOpen(true)}>
                Escolher datas...
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Próximo mês"
            onClick={() => onNavigate({ ...filters, period: shiftMonth(filters.period, 1, today) })}
          >
            <ChevronRight aria-hidden />
          </Button>
        </div>

        <div className="relative min-w-48 flex-1">
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar pela descrição"
            aria-label="Buscar lançamentos"
            className="pl-9"
            maxLength={80}
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Tipo" className="inline-flex rounded-lg border bg-muted p-1">
          {TYPE_OPTIONS.map((opt) => {
            const checked = filters.type === opt.value
            return (
              <button
                key={opt.label}
                type="button"
                aria-pressed={checked}
                onClick={() =>
                  onNavigate({
                    ...filters,
                    type: opt.value,
                    categoryIds: opt.value === "transfer" ? [] : filters.categoryIds,
                  })
                }
                className={cn(
                  "h-8 rounded-md px-2.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring sm:px-3",
                  checked && "bg-card text-foreground shadow-soft",
                )}
              >
                {opt.label}
              </button>
            )
          })}
        </div>
        <Button variant="outline" onClick={() => setDialogOpen(true)}>
          <SlidersHorizontal aria-hidden data-icon="inline-start" />
          Filtros
          {active > 0 ? (
            <Badge className="ml-1 h-5 min-w-5 rounded-full px-1.5">
              <span className="sr-only">ativos: </span>
              {active}
            </Badge>
          ) : null}
        </Button>
        {active > 0 || filters.search ? (
          <Button
            variant="ghost"
            onClick={() => {
              setSearch("")
              onNavigate({ ...EMPTY_FILTERS(today), period: filters.period })
            }}
          >
            <X aria-hidden data-icon="inline-start" />
            Limpar filtros
          </Button>
        ) : null}
      </div>

      <ResponsiveDialog open={dialogOpen} onOpenChange={setDialogOpen} title="Filtros">
        {dialogOpen ? (
          <FiltersForm
            key={uid}
            filters={filters}
            accounts={accounts}
            cards={cards}
            categories={categories}
            onApply={(next) => {
              setDialogOpen(false)
              onNavigate(next)
            }}
            onClear={() => {
              setDialogOpen(false)
              setSearch("")
              onNavigate(EMPTY_FILTERS(today))
            }}
          />
        ) : null}
      </ResponsiveDialog>
    </div>
  )
}

function CheckList({
  legend,
  options,
  selected,
  onChange,
}: {
  legend: string
  options: FilterOption[]
  selected: string[]
  onChange: (ids: string[]) => void
}) {
  const uid = useId()
  if (options.length === 0) return null
  return (
    <fieldset className="min-w-0 space-y-2">
      <legend className="mb-2 text-sm font-medium">{legend}</legend>
      <div className="max-h-56 space-y-1 overflow-y-auto rounded-lg border p-2">
        {options.map((opt) => {
          const id = `${uid}-${opt.id}`
          const checked = selected.includes(opt.id)
          return (
            <div
              key={opt.id}
              className={cn("flex items-center gap-2 py-1", opt.parentId && "pl-6")}
            >
              <Checkbox
                id={id}
                checked={checked}
                onCheckedChange={(v) =>
                  onChange(
                    v === true ? [...selected, opt.id] : selected.filter((s) => s !== opt.id),
                  )
                }
              />
              <Label htmlFor={id} className="font-normal">
                {opt.name}
              </Label>
            </div>
          )
        })}
      </div>
    </fieldset>
  )
}

function FiltersForm({
  filters,
  accounts,
  cards,
  categories,
  onApply,
  onClear,
}: {
  filters: TransactionFilters
  accounts: FilterOption[]
  cards: FilterOption[]
  categories: FilterOption[]
  onApply: (next: TransactionFilters) => void
  onClear: () => void
}) {
  const uid = useId()
  const [draft, setDraft] = useState(filters)
  const range = draft.period.kind === "range" ? draft.period : { from: null, to: null }
  const visibleCategories =
    draft.type === "transfer" ? [] : categories.filter((c) => !draft.type || c.kind === draft.type)

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault()
        onApply(draft)
      }}
    >
      <fieldset className="min-w-0">
        <legend className="mb-2 text-sm font-medium">Período personalizado</legend>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor={`${uid}-from`} className="font-normal">
              De
            </Label>
            <Input
              id={`${uid}-from`}
              type="date"
              value={range.from ?? ""}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  period: { kind: "range", from: e.target.value || null, to: range.to },
                })
              }
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`${uid}-to`} className="font-normal">
              Até
            </Label>
            <Input
              id={`${uid}-to`}
              type="date"
              value={range.to ?? ""}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  period: { kind: "range", from: range.from, to: e.target.value || null },
                })
              }
            />
          </div>
        </div>
      </fieldset>

      <CheckList
        legend="Contas"
        options={accounts}
        selected={draft.accountIds}
        onChange={(accountIds) => setDraft({ ...draft, accountIds })}
      />
      <CheckList
        legend="Cartões"
        options={cards}
        selected={draft.cardIds}
        onChange={(cardIds) => setDraft({ ...draft, cardIds })}
      />
      <CheckList
        legend="Categorias"
        options={visibleCategories}
        selected={draft.categoryIds}
        onChange={(categoryIds) => setDraft({ ...draft, categoryIds })}
      />

      <fieldset className="min-w-0">
        <legend className="mb-2 text-sm font-medium">Situação</legend>
        <div className="inline-flex rounded-lg border bg-muted p-1">
          {(
            [
              { value: null, label: "Tudo" },
              { value: "paid", label: "Pagos" },
              { value: "pending", label: "Pendentes" },
            ] as const
          ).map((opt) => (
            <label
              key={opt.label}
              className={cn(
                "flex h-8 cursor-pointer items-center rounded-md px-3 text-sm font-medium text-muted-foreground has-focus-visible:outline-2 has-focus-visible:outline-ring",
                draft.status === opt.value && "bg-card text-foreground shadow-soft",
              )}
            >
              <input
                type="radio"
                name={`${uid}-status`}
                className="sr-only"
                checked={draft.status === opt.value}
                onChange={() => setDraft({ ...draft, status: opt.value })}
              />
              {opt.label}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="min-w-0">
        <legend className="mb-2 text-sm font-medium">Valor</legend>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor={`${uid}-min`} className="font-normal">
              A partir de
            </Label>
            <MoneyInput
              id={`${uid}-min`}
              value={draft.minCents ?? 0n}
              onValueChange={(v) => setDraft({ ...draft, minCents: v > 0n ? v : null })}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`${uid}-max`} className="font-normal">
              Até
            </Label>
            <MoneyInput
              id={`${uid}-max`}
              value={draft.maxCents ?? 0n}
              onValueChange={(v) => setDraft({ ...draft, maxCents: v > 0n ? v : null })}
            />
          </div>
        </div>
      </fieldset>

      <div className="space-y-1.5">
        <Label htmlFor={`${uid}-tag`}>Etiqueta</Label>
        <Input
          id={`${uid}-tag`}
          value={draft.tag ?? ""}
          onChange={(e) => setDraft({ ...draft, tag: e.target.value.replace(/^#+/, "") || null })}
          placeholder="Ex.: viagem"
          maxLength={30}
        />
      </div>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="ghost" onClick={onClear}>
          Limpar tudo
        </Button>
        <Button type="submit">Aplicar filtros</Button>
      </div>
    </form>
  )
}
