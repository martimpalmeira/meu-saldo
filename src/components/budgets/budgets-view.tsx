"use client"

import { ChevronLeft, ChevronRight, Copy, Pencil, Plus, Sparkles, Wallet } from "lucide-react"
import Link from "next/link"
import { useState } from "react"
import { toast } from "sonner"
import { FormAlert } from "@/components/auth/form-alert"
import { MoneyInput } from "@/components/forms/money-input"
import { IconChip } from "@/components/shared/icon-chip"
import { ResponsiveDialog } from "@/components/shared/responsive-dialog"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Progress } from "@/components/ui/progress"
import { budgetLevel } from "@/lib/budgets"
import { formatMonthLabel } from "@/lib/dates"
import { fiftyThirtyTwenty, formatCents } from "@/lib/money"
import { cn } from "@/lib/utils"
import {
  copyPreviousBudgetsAction,
  setBudgetAction,
  suggestBudgetsAction,
} from "@/server/actions/planning"
import type { BudgetItem, BudgetMonth } from "@/server/data/budgets"

const upperFirst = (text: string) => text.charAt(0).toLocaleUpperCase("pt-BR") + text.slice(1)

const LEVEL_BAR = {
  ok: "[&>div]:bg-positive",
  warning: "[&>div]:bg-warning",
  over: "[&>div]:bg-negative",
} as const

/** Planned × spent of one category, colored bar plus words (never color alone). */
function BudgetRow({ item, onEdit }: { item: BudgetItem; onEdit: () => void }) {
  const budget = item.budgetCents!
  const level = budgetLevel(item.spentCents, budget)
  const left = budget - item.spentCents
  return (
    <li className="space-y-2 py-3">
      <div className="flex items-center gap-3">
        <IconChip icon={item.icon} color={item.color} size="sm" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">
            {item.name}
            {item.archived ? <span className="text-muted-foreground"> (arquivada)</span> : null}
          </p>
          <p className="text-sm text-muted-foreground">
            <span className="money text-foreground">{formatCents(item.spentCents)}</span> de{" "}
            <span className="money">{formatCents(budget)}</span>
          </p>
        </div>
        <p
          className={cn(
            "text-right text-sm",
            level === "over" ? "text-negative" : "text-muted-foreground",
          )}
        >
          {left >= 0n ? "Restam " : "Passou "}
          <span className="money font-medium">{formatCents(left >= 0n ? left : -left)}</span>
        </p>
        <Button
          variant="ghost"
          size="icon"
          onClick={onEdit}
          aria-label={`Editar orçamento de ${item.name}`}
        >
          <Pencil aria-hidden />
        </Button>
      </div>
      <div className="flex items-center gap-3">
        <Progress
          value={Math.min(100, item.percent ?? 0)}
          aria-label={`Orçamento de ${item.name}`}
          aria-valuetext={`${item.percent}% usado`}
          className={cn("h-2 flex-1", LEVEL_BAR[level])}
        />
        <span
          className={cn(
            "w-12 text-right text-xs font-medium tabular-nums",
            level === "over" && "text-negative",
            level === "warning" && "text-warning",
          )}
        >
          {item.percent}%
        </span>
      </div>
    </li>
  )
}

function BudgetForm({
  item,
  month,
  onDone,
}: {
  item: BudgetItem
  month: string
  onDone: (message: string) => void
}) {
  const [amount, setAmount] = useState(item.budgetCents ?? 0n)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  async function save(amountCents: bigint) {
    setPending(true)
    const result = await setBudgetAction({ categoryId: item.categoryId, month, amountCents })
    setPending(false)
    if (!result.ok) setError(result.error)
    else onDone(amountCents === 0n ? "Orçamento removido." : "Orçamento salvo.")
  }
  return (
    <form
      noValidate
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault()
        if (amount <= 0n) {
          setError("Informe um valor maior que zero.")
          return
        }
        void save(amount)
      }}
    >
      {error ? <FormAlert>{error}</FormAlert> : null}
      <div className="space-y-2">
        <Label htmlFor="budget-amount">Quanto quer gastar no mês?</Label>
        <MoneyInput
          id="budget-amount"
          value={amount}
          onValueChange={(v) => setAmount(v < 0n ? -v : v)}
          autoFocus
          className="h-12 text-xl font-semibold"
        />
        <p className="text-sm text-muted-foreground">
          Gasto até agora: <span className="money">{formatCents(item.spentCents)}</span>. As
          subcategorias somam aqui.
        </p>
      </div>
      <div className="flex flex-col-reverse gap-2 sm:flex-row">
        {item.budgetCents !== null ? (
          <Button
            type="button"
            variant="ghost"
            className="text-destructive sm:mr-auto"
            disabled={pending}
            onClick={() => save(0n)}
          >
            Remover orçamento
          </Button>
        ) : null}
        <Button type="submit" size="lg" className="sm:ml-auto sm:min-w-40" disabled={pending}>
          {pending ? "Salvando..." : "Salvar"}
        </Button>
      </div>
    </form>
  )
}

/** 50/30/20 with the income from the onboarding (spec 7.2 step 5): planned per group. */
function FiftyThirtyTwenty({ data }: { data: BudgetMonth }) {
  if (!data.incomeCents) return null
  const ref = fiftyThirtyTwenty(data.incomeCents)
  const rows = [
    { key: "essentials", label: "Essenciais (50%)", ref: ref.essentials },
    { key: "lifestyle", label: "Estilo de vida (30%)", ref: ref.lifestyle },
    { key: "savings", label: "Poupar e investir (20%)", ref: ref.savings },
  ] as const
  return (
    <Card className="gap-3 px-4 py-4">
      <div>
        <h2 className="font-semibold">Regra 50/30/20</h2>
        <p className="text-sm text-muted-foreground">
          Com a renda de <span className="money">{formatCents(data.incomeCents)}</span> que você
          informou, uma referência para planejar. O orçado vem dos grupos das categorias.
        </p>
      </div>
      <ul className="space-y-2 text-sm">
        {rows.map((r) => (
          <li key={r.key} className="flex flex-wrap justify-between gap-x-3">
            <span>{r.label}</span>
            <span className="text-muted-foreground">
              orçado{" "}
              <span className="money text-foreground">
                {formatCents(data.budgetedByGroup[r.key])}
              </span>{" "}
              · referência <span className="money">{formatCents(r.ref)}</span>
            </span>
          </li>
        ))}
      </ul>
    </Card>
  )
}

export function BudgetsView({ data, currentMonth }: { data: BudgetMonth; currentMonth: string }) {
  const [editing, setEditing] = useState<BudgetItem | null>(null)
  const [busy, setBusy] = useState(false)
  const withBudget = data.items.filter((i) => i.budgetCents !== null)
  const without = data.items.filter((i) => i.budgetCents === null && !i.archived)
  const left = data.budgetedCents - data.spentInBudgetsCents
  const past = data.month < currentMonth

  async function quick(kind: "copy" | "suggest") {
    setBusy(true)
    const result =
      kind === "copy"
        ? await copyPreviousBudgetsAction({ month: data.month })
        : await suggestBudgetsAction({ month: data.month })
    setBusy(false)
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    const n = result.data.count
    if (n === 0) toast.info("Todas as categorias já têm orçamento neste mês.")
    else if (kind === "copy")
      toast.success(n === 1 ? "1 orçamento copiado." : `${n} orçamentos copiados.`)
    else
      toast.success(
        `${n === 1 ? "1 orçamento sugerido" : `${n} orçamentos sugeridos`}. Ajuste os valores se quiser.`,
      )
  }

  return (
    <div className="space-y-6">
      <nav aria-label="Mês do orçamento" className="flex flex-wrap items-center gap-2">
        <Button asChild variant="outline" size="icon" aria-label="Mês anterior">
          <Link href={`/orcamentos?mes=${data.prevMonth}`}>
            <ChevronLeft aria-hidden />
          </Link>
        </Button>
        <h2 className="min-w-44 text-center text-lg font-semibold">
          {upperFirst(formatMonthLabel(data.month))}
        </h2>
        <Button asChild variant="outline" size="icon" aria-label="Próximo mês">
          <Link href={`/orcamentos?mes=${data.nextMonth}`}>
            <ChevronRight aria-hidden />
          </Link>
        </Button>
        {data.month !== currentMonth ? (
          <Button asChild variant="ghost">
            <Link href="/orcamentos">Ir para o mês atual</Link>
          </Button>
        ) : null}
        <div className="flex flex-wrap gap-2 sm:ml-auto">
          <Button
            variant="outline"
            disabled={busy || data.previousCount === 0}
            onClick={() => quick("copy")}
          >
            <Copy aria-hidden data-icon="inline-start" />
            Copiar do mês anterior
          </Button>
          <Button variant="outline" disabled={busy} onClick={() => quick("suggest")}>
            <Sparkles aria-hidden data-icon="inline-start" />
            Sugerir pela média
          </Button>
        </div>
      </nav>

      <section aria-label="Resumo do orçamento" className="grid gap-3 sm:grid-cols-3">
        <Card className="gap-1 px-4 py-4">
          <p className="text-sm text-muted-foreground">Orçado</p>
          <p className="money text-2xl font-semibold">{formatCents(data.budgetedCents)}</p>
        </Card>
        <Card className="gap-1 px-4 py-4">
          <p className="text-sm text-muted-foreground">Gasto</p>
          <p className="money text-2xl font-semibold">{formatCents(data.spentInBudgetsCents)}</p>
          <p className="text-xs text-muted-foreground">Nas categorias com orçamento.</p>
        </Card>
        <Card className="gap-1 px-4 py-4">
          <p className="text-sm text-muted-foreground">
            {left >= 0n ? "Restante" : "Passou do orçado"}
          </p>
          <p className={cn("money text-2xl font-semibold", left < 0n && "text-negative")}>
            {left < 0n ? "− " : ""}
            {formatCents(left >= 0n ? left : -left)}
          </p>
          {data.dailyAllowanceCents !== null && !past ? (
            <p className="text-sm">
              Pode gastar{" "}
              <span className="money font-semibold">{formatCents(data.dailyAllowanceCents)}</span>{" "}
              por dia até o fim do mês.
            </p>
          ) : null}
        </Card>
      </section>

      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <Card className="gap-0 px-4 py-2">
          <h2 className="py-2 font-semibold">Categorias com orçamento ({withBudget.length})</h2>
          {withBudget.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-8 text-center">
              <Wallet aria-hidden className="size-8 text-muted-foreground" />
              <p className="font-medium">Nenhum orçamento neste mês</p>
              <p className="max-w-sm text-sm text-muted-foreground">
                Escolha um valor para as categorias ao lado, copie do mês anterior ou peça uma
                sugestão pela média dos seus gastos.
              </p>
            </div>
          ) : (
            <ul className="divide-y">
              {withBudget.map((item) => (
                <BudgetRow key={item.categoryId} item={item} onEdit={() => setEditing(item)} />
              ))}
            </ul>
          )}
        </Card>

        <div className="space-y-6 self-start">
          <Card className="gap-0 px-4 py-2">
            <h2 className="py-2 font-semibold">Sem orçamento</h2>
            {without.length === 0 ? (
              <p className="py-3 text-sm text-muted-foreground">
                Todas as categorias de despesa têm orçamento.
              </p>
            ) : (
              <ul className="divide-y">
                {without.map((item) => (
                  <li key={item.categoryId} className="flex items-center gap-3 py-2.5">
                    <IconChip icon={item.icon} color={item.color} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{item.name}</p>
                      <p className="text-xs text-muted-foreground">
                        Gasto: <span className="money">{formatCents(item.spentCents)}</span>
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      onClick={() => setEditing(item)}
                      aria-label={`Definir orçamento de ${item.name}`}
                    >
                      <Plus aria-hidden data-icon="inline-start" />
                      Definir
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <FiftyThirtyTwenty data={data} />
        </div>
      </div>

      <ResponsiveDialog
        open={editing !== null}
        onOpenChange={(open) => (open ? null : setEditing(null))}
        title={editing ? `Orçamento de ${editing.name}` : "Orçamento"}
        description={upperFirst(formatMonthLabel(data.month))}
      >
        {editing ? (
          <BudgetForm
            key={editing.categoryId}
            item={editing}
            month={data.month}
            onDone={(message) => {
              toast.success(message)
              setEditing(null)
            }}
          />
        ) : null}
      </ResponsiveDialog>
    </div>
  )
}
