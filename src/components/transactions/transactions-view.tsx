"use client"

import {
  ArrowDownRight,
  ArrowUpRight,
  CheckCheck,
  Receipt,
  Scale,
  SearchX,
  Tags,
  Trash2,
  X,
} from "lucide-react"
import { useCallback, useMemo, useState, useTransition } from "react"
import { toast } from "sonner"
import { QuickAddButton } from "@/components/forms/quick-add"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { EmptyState } from "@/components/shared/empty-state"
import { StatCard } from "@/components/shared/stat-card"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Field, FieldLabel } from "@/components/ui/field"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { formatDayLabel, formatMonthLabel } from "@/lib/dates"
import {
  countActiveFilters,
  EMPTY_FILTERS,
  type SearchParamsRecord,
  type TransactionFilters,
} from "@/lib/transaction-filters"
import { cn } from "@/lib/utils"
import { callAction } from "@/lib/offline/call-action"
import {
  deleteTransactionsAction,
  loadTransactionsPageAction,
  recategorizeTransactionsAction,
  setTransactionsStatusAction,
} from "@/server/actions/transactions"
import type { TransactionListItem } from "@/server/data/transactions"
import { NetAmount } from "./signed-amount"
import {
  type FilterOption,
  TransactionFiltersBar,
  useFilterNavigation,
} from "./transaction-filters-bar"
import { TransactionRow } from "./transaction-row"
import { toastDeleted } from "./undo-toast"

type Page = {
  items: TransactionListItem[]
  nextCursor: string | null
  dayTotals: Record<string, bigint>
}

export function TransactionsView({
  today,
  filters,
  params,
  initial,
  totals,
  accounts,
  cards,
  categories,
}: {
  today: string
  filters: TransactionFilters
  params: SearchParamsRecord
  initial: Page
  totals: { income: bigint; expense: bigint; result: bigint; count: number }
  accounts: FilterOption[]
  cards: FilterOption[]
  categories: FilterOption[]
}) {
  const { apply, pending: navigating } = useFilterNavigation(today)
  const onNavigate = useCallback((next: TransactionFilters) => apply(next), [apply])

  // Extra pages, hidden (just deleted) rows and the selection reset when the server data changes.
  const [base, setBase] = useState(initial)
  const [extra, setExtra] = useState<Page[]>([])
  const [hidden, setHidden] = useState<Set<string>>(new Set())
  const [selected, setSelected] = useState<Set<string>>(new Set())
  if (base !== initial) {
    setBase(initial)
    setExtra([])
    setHidden(new Set())
    setSelected(new Set())
  }

  const [loadingMore, startLoadingMore] = useTransition()
  const [busy, setBusy] = useState(false)
  const [recategorizing, setRecategorizing] = useState(false)
  const [targetCategory, setTargetCategory] = useState("")

  const pages = [initial, ...extra]
  const nextCursor = pages.at(-1)?.nextCursor ?? null
  const dayTotals = useMemo(
    () => Object.assign({}, ...pages.map((p) => p.dayTotals)) as Record<string, bigint>,
    // eslint-disable-next-line react-hooks/exhaustive-deps -- pages is derived from these two
    [initial, extra],
  )
  const items = pages.flatMap((p) => p.items).filter((i) => !hidden.has(i.id))
  const groups: { date: string; items: TransactionListItem[] }[] = []
  for (const item of items) {
    const last = groups.at(-1)
    if (last && last.date === item.date) last.items.push(item)
    else groups.push({ date: item.date, items: [item] })
  }

  const byAccount = filters.accountIds.length > 0 || filters.cardIds.length > 0
  const hasFilters = countActiveFilters(filters) > 0 || filters.search !== ""
  const selectedIds = [...selected]

  const loadMore = () => {
    if (!nextCursor) return
    startLoadingMore(async () => {
      const result = await callAction(loadTransactionsPageAction({ params, cursor: nextCursor }))
      if (result.ok) setExtra((e) => [...e, result.data])
      else toast.error(result.error)
    })
  }

  const toggle = (id: string, on: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev)
      if (on) next.add(id)
      else next.delete(id)
      return next
    })

  async function bulkPaid() {
    setBusy(true)
    const result = await callAction(
      setTransactionsStatusAction({ ids: selectedIds, status: "paid" }),
    )
    setBusy(false)
    if (!result.ok) return toast.error(result.error)
    toast.success(
      selectedIds.length === 1
        ? "Marcado como pago."
        : `${selectedIds.length} lançamentos marcados como pagos.`,
    )
    setSelected(new Set())
  }

  async function bulkDelete() {
    setBusy(true)
    const result = await callAction(deleteTransactionsAction({ ids: selectedIds }))
    setBusy(false)
    if (!result.ok) return toast.error(result.error)
    setHidden((h) => new Set([...h, ...result.data.ids]))
    setSelected(new Set())
    toastDeleted(
      result.data.ids,
      selectedIds.length === 1
        ? "Lançamento excluído."
        : `${selectedIds.length} lançamentos excluídos.`,
    )
  }

  const selectedItems = items.filter((i) => selected.has(i.id))
  const selectedKind = new Set(selectedItems.map((i) => i.type))
  const recategorizeOptions =
    selectedKind.size === 1 && !selectedKind.has("transfer")
      ? categories.filter((c) => c.kind === [...selectedKind][0])
      : []

  const periodText =
    filters.period.kind === "month"
      ? `em ${formatMonthLabel(filters.period.month)}`
      : "nesse período"

  return (
    <div className="space-y-5">
      <TransactionFiltersBar
        filters={filters}
        today={today}
        accounts={accounts}
        cards={cards}
        categories={categories}
        onNavigate={onNavigate}
      />

      <section
        aria-label="Totais do filtro"
        className={cn("grid grid-cols-2 gap-3 md:grid-cols-3", navigating && "opacity-60")}
      >
        <StatCard label="Receitas" cents={totals.income} icon={ArrowUpRight} tone="positive" />
        <StatCard label="Despesas" cents={totals.expense} icon={ArrowDownRight} tone="negative" />
        <StatCard
          label="Resultado"
          cents={totals.result}
          icon={Scale}
          className="col-span-2 md:col-span-1"
          hint={`${totals.count} ${totals.count === 1 ? "lançamento" : "lançamentos"}`}
        />
      </section>

      {items.length === 0 ? (
        hasFilters ? (
          <EmptyState
            icon={SearchX}
            title="Nada encontrado com esses filtros"
            description="Tente outra busca ou limpe os filtros para ver tudo."
            action={
              <Button
                variant="outline"
                onClick={() => onNavigate({ ...EMPTY_FILTERS(today), period: filters.period })}
              >
                Limpar filtros
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={Receipt}
            title={`Nenhum lançamento ${periodText}`}
            description="Registre um gasto ou uma receita. Leva só alguns segundos."
            action={<QuickAddButton />}
          />
        )
      ) : (
        <div className={cn("space-y-4", navigating && "opacity-60")} aria-busy={navigating}>
          {groups.map((group) => (
            <section key={group.date} aria-label={formatDayLabel(group.date, today)}>
              <div className="mb-1.5 flex items-baseline justify-between gap-2 px-1">
                <h2 className="text-sm font-semibold text-muted-foreground">
                  {formatDayLabel(group.date, today)}
                </h2>
                {dayTotals[group.date] !== undefined ? (
                  <span className="text-sm text-muted-foreground">
                    <span className="sr-only">Saldo do dia: </span>
                    <NetAmount cents={dayTotals[group.date]!} />
                  </span>
                ) : null}
              </div>
              <Card className="gap-0 divide-y overflow-hidden py-0">
                {group.items.map((item) => (
                  <TransactionRow
                    key={item.id}
                    item={item}
                    showDirection={byAccount}
                    selected={selected.has(item.id)}
                    onSelectedChange={(on) => toggle(item.id, on)}
                  />
                ))}
              </Card>
            </section>
          ))}
          {nextCursor ? (
            <div className="flex justify-center pt-2">
              <Button variant="outline" onClick={loadMore} disabled={loadingMore}>
                {loadingMore ? "Carregando..." : "Carregar mais"}
              </Button>
            </div>
          ) : null}
        </div>
      )}

      {selected.size > 0 ? (
        <div
          role="toolbar"
          aria-label="Ações com os selecionados"
          className="fixed inset-x-3 bottom-24 z-40 mx-auto flex max-w-2xl flex-wrap items-center gap-2 rounded-xl border bg-card p-2 shadow-lifted md:bottom-6"
        >
          <p className="px-2 text-sm font-medium" aria-live="polite">
            {selected.size} {selected.size === 1 ? "selecionado" : "selecionados"}
          </p>
          <div className="ml-auto flex flex-wrap gap-1">
            <Button variant="ghost" size="sm" disabled={busy} onClick={bulkPaid}>
              <CheckCheck aria-hidden data-icon="inline-start" />
              Marcar como pago
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() => {
                setTargetCategory("")
                setRecategorizing(true)
              }}
            >
              <Tags aria-hidden data-icon="inline-start" />
              Mudar categoria
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="text-destructive"
              disabled={busy}
              onClick={bulkDelete}
            >
              <Trash2 aria-hidden data-icon="inline-start" />
              Excluir
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Limpar seleção"
              onClick={() => setSelected(new Set())}
            >
              <X aria-hidden />
            </Button>
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={recategorizing}
        onOpenChange={setRecategorizing}
        title="Mudar categoria"
        description={
          recategorizeOptions.length > 0
            ? `Escolha a nova categoria para ${selected.size === 1 ? "o lançamento" : `os ${selected.size} lançamentos`}.`
            : "Selecione só despesas ou só receitas (transferências não têm categoria)."
        }
        confirmLabel="Mudar"
        destructive={false}
        onConfirm={async () => {
          if (recategorizeOptions.length === 0) return "Ajuste a seleção e tente de novo."
          if (!targetCategory) return "Escolha uma categoria."
          const result = await callAction(
            recategorizeTransactionsAction({
              ids: selectedIds,
              categoryId: targetCategory,
            }),
          )
          if (!result.ok) return result.error
          toast.success("Categoria alterada.")
          setSelected(new Set())
        }}
      >
        {recategorizeOptions.length > 0 ? (
          <Field>
            <FieldLabel htmlFor="bulk-category">Nova categoria</FieldLabel>
            <Select value={targetCategory} onValueChange={setTargetCategory}>
              <SelectTrigger id="bulk-category" className="w-full">
                <SelectValue placeholder="Escolha uma categoria" />
              </SelectTrigger>
              <SelectContent>
                {recategorizeOptions.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.parentId ? `   ${c.name}` : c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        ) : null}
      </ConfirmDialog>
    </div>
  )
}
