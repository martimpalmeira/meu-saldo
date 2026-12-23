"use client"

import {
  CalendarClock,
  CircleStop,
  EllipsisVertical,
  Pause,
  Pencil,
  Play,
  Repeat,
  Trash2,
} from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { QuickAddButton } from "@/components/forms/quick-add"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { EmptyState } from "@/components/shared/empty-state"
import { IconChip } from "@/components/shared/icon-chip"
import { ResponsiveDialog } from "@/components/shared/responsive-dialog"
import { SignedAmount } from "@/components/transactions/signed-amount"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { formatDayLabel, formatShortDate } from "@/lib/dates"
import { formatCents } from "@/lib/money"
import { cn } from "@/lib/utils"
import { callAction } from "@/lib/offline/call-action"
import {
  deleteRecurrenceAction,
  endRecurrenceAction,
  setRecurrencePausedAction,
} from "@/server/actions/recurrences"
import type { RecurrenceListItem, UpcomingOccurrence } from "@/server/data/recurrences"
import { type CategoryOption, type Option, RuleForm } from "./rule-form"

type Confirm = { kind: "end" | "delete"; rule: RecurrenceListItem } | null

const ruleTitle = (r: { description: string; categoryName: string | null }) =>
  r.description || r.categoryName || "Sem descrição"

function RuleRow({
  rule,
  today,
  onEdit,
  onConfirm,
}: {
  rule: RecurrenceListItem
  today: string
  onEdit: () => void
  onConfirm: (kind: "end" | "delete") => void
}) {
  const title = ruleTitle(rule)
  const source = rule.cardName ?? rule.accountName
  async function togglePause() {
    const paused = rule.state === "active"
    const result = await callAction(setRecurrencePausedAction({ id: rule.id, paused }))
    if (result.ok) {
      toast.success(
        paused ? "Recorrência pausada. Nada novo entra até você retomar." : "Recorrência retomada.",
      )
    } else toast.error(result.error)
  }
  return (
    <li className="flex items-center gap-3 py-3">
      <IconChip icon={rule.categoryIcon ?? "other"} color={rule.categoryColor ?? 12} />
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{title}</p>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
          <span>{rule.label}</span>
          {source ? <span className="truncate">· {source}</span> : null}
        </p>
        <p className="mt-1 flex flex-wrap items-center gap-2 text-sm">
          {rule.state === "paused" ? (
            <Badge variant="outline" className="gap-1 border-warning/50 font-normal text-warning">
              <Pause aria-hidden className="size-3" />
              Pausada
            </Badge>
          ) : null}
          {rule.state === "ended" ? (
            <Badge variant="secondary" className="font-normal">
              Encerrada
            </Badge>
          ) : rule.nextDate ? (
            <span className="text-muted-foreground">
              {rule.state === "paused" ? "Se retomar, volta em" : "Próximo:"}{" "}
              <span className="text-foreground">
                {rule.nextDate === today ? "hoje" : formatShortDate(rule.nextDate)}
              </span>
            </span>
          ) : null}
          {rule.endDate && rule.state !== "ended" ? (
            <span className="text-muted-foreground">· até {formatShortDate(rule.endDate)}</span>
          ) : null}
        </p>
      </div>
      <SignedAmount kind={rule.type} cents={rule.amountCents} />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label={`Ações de ${title}`}>
            <EllipsisVertical aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {rule.state !== "ended" ? (
            <>
              <DropdownMenuItem onSelect={onEdit}>
                <Pencil aria-hidden />
                Editar
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={togglePause}>
                {rule.state === "active" ? <Pause aria-hidden /> : <Play aria-hidden />}
                {rule.state === "active" ? "Pausar" : "Retomar"}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => onConfirm("end")}>
                <CircleStop aria-hidden />
                Encerrar
              </DropdownMenuItem>
              <DropdownMenuSeparator />
            </>
          ) : null}
          <DropdownMenuItem variant="destructive" onSelect={() => onConfirm("delete")}>
            <Trash2 aria-hidden />
            Excluir
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  )
}

export function RecurrencesView({
  today,
  rules,
  upcoming,
  monthlyExpenseCents,
  monthlyIncomeCents,
  accounts,
  cards,
  categories,
}: {
  today: string
  rules: RecurrenceListItem[]
  upcoming: UpcomingOccurrence[]
  monthlyExpenseCents: bigint
  monthlyIncomeCents: bigint
  accounts: Option[]
  cards: Option[]
  categories: CategoryOption[]
}) {
  const [editing, setEditing] = useState<RecurrenceListItem | null>(null)
  const [confirm, setConfirm] = useState<Confirm>(null)
  const live = rules.filter((r) => r.state !== "ended")
  const ended = rules.filter((r) => r.state === "ended")

  const newButton = (
    <QuickAddButton repeat variant="default">
      Nova recorrência
    </QuickAddButton>
  )

  const list = (items: RecurrenceListItem[]) => (
    <ul className="divide-y">
      {items.map((r) => (
        <RuleRow
          key={r.id}
          rule={r}
          today={today}
          onEdit={() => setEditing(r)}
          onConfirm={(kind) => setConfirm({ kind, rule: r })}
        />
      ))}
    </ul>
  )

  return (
    <div className="space-y-6">
      {live.length === 0 ? (
        <EmptyState
          icon={Repeat}
          title="Nenhum lançamento recorrente"
          description="Cadastre aluguel, assinaturas e salário uma vez só. Eles entram sozinhos na data certa."
          action={newButton}
        />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <Card className="gap-1 px-4 py-4">
              <p className="text-sm text-muted-foreground">Gastos fixos por mês</p>
              <p className="money text-2xl font-semibold">{formatCents(monthlyExpenseCents)}</p>
              <p className="text-xs text-muted-foreground">
                Média mensal das despesas recorrentes ativas.
              </p>
            </Card>
            <Card className="gap-1 px-4 py-4">
              <p className="text-sm text-muted-foreground">Receitas fixas por mês</p>
              <p className="money text-2xl font-semibold">{formatCents(monthlyIncomeCents)}</p>
              <p className="text-xs text-muted-foreground">
                Média mensal das receitas recorrentes ativas.
              </p>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
            <Card className="gap-0 px-4 py-2">
              <div className="flex flex-wrap items-center justify-between gap-2 py-2">
                <h2 className="font-semibold">Recorrências ({live.length})</h2>
                {newButton}
              </div>
              {list(live)}
            </Card>

            <Card className="gap-0 self-start px-4 py-2">
              <h2 className="flex items-center gap-2 py-2 font-semibold">
                <CalendarClock aria-hidden className="size-4 text-muted-foreground" />
                Próximos 30 dias
              </h2>
              {upcoming.length === 0 ? (
                <p className="py-3 text-sm text-muted-foreground">
                  Nada previsto para os próximos 30 dias.
                </p>
              ) : (
                <ul className="divide-y">
                  {upcoming.map((u) => (
                    <li key={`${u.ruleId}-${u.date}`} className="flex items-center gap-3 py-2.5">
                      <IconChip
                        icon={u.categoryIcon ?? "other"}
                        color={u.categoryColor ?? 12}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{ruleTitle(u)}</p>
                        <p className="text-xs text-muted-foreground">
                          {formatDayLabel(u.date, today)}
                        </p>
                      </div>
                      <SignedAmount kind={u.type} cents={u.amountCents} className="text-sm" />
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </>
      )}

      {ended.length > 0 ? (
        <details className={cn("rounded-xl border bg-card px-4 py-3")}>
          <summary className="cursor-pointer text-sm font-medium text-muted-foreground">
            Encerradas ({ended.length})
          </summary>
          <div className="mt-1">{list(ended)}</div>
        </details>
      ) : null}

      <ResponsiveDialog
        open={editing !== null}
        onOpenChange={(open) => (open ? null : setEditing(null))}
        title="Editar recorrência"
        description={editing ? ruleTitle(editing) : undefined}
      >
        {editing ? (
          <RuleForm
            key={editing.id}
            rule={editing}
            accounts={accounts}
            cards={cards}
            categories={categories}
            onDone={() => {
              toast.success("Recorrência atualizada.")
              setEditing(null)
            }}
          />
        ) : null}
      </ResponsiveDialog>

      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(open) => (open ? null : setConfirm(null))}
        title={
          confirm?.kind === "end"
            ? `Encerrar “${confirm ? ruleTitle(confirm.rule) : ""}”?`
            : `Excluir “${confirm ? ruleTitle(confirm.rule) : ""}”?`
        }
        description={
          confirm?.kind === "end"
            ? "Nada novo vai entrar a partir de amanhã. Os lançamentos que já estão na lista continuam lá."
            : "A recorrência sai da lista. Os lançamentos que ela já criou continuam em Transações."
        }
        confirmLabel={confirm?.kind === "end" ? "Encerrar" : "Excluir"}
        onConfirm={async () => {
          if (!confirm) return
          const result =
            confirm.kind === "end"
              ? await callAction(endRecurrenceAction({ id: confirm.rule.id }))
              : await callAction(deleteRecurrenceAction({ id: confirm.rule.id }))
          if (!result.ok) return result.error
          toast.success(confirm.kind === "end" ? "Recorrência encerrada." : "Recorrência excluída.")
        }}
      />
    </div>
  )
}
