"use client"

import {
  Archive,
  ArchiveRestore,
  EllipsisVertical,
  History,
  Minus,
  Pencil,
  Plus,
  Target,
  Trash2,
  Trophy,
} from "lucide-react"
import { useCallback, useState } from "react"
import { toast } from "sonner"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { EmptyState } from "@/components/shared/empty-state"
import { IconChip } from "@/components/shared/icon-chip"
import { ResponsiveDialog } from "@/components/shared/responsive-dialog"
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
import { formatShortDate } from "@/lib/dates"
import { goalPercent } from "@/lib/goals"
import { formatCents } from "@/lib/money"
import { cn } from "@/lib/utils"
import { callAction } from "@/lib/offline/call-action"
import { deleteGoalAction, setGoalArchivedAction } from "@/server/actions/planning"
import type { GoalItem } from "@/server/data/goals"
import { Celebration } from "./celebration"
import { ContributionForm, ContributionHistory, GoalForm } from "./goal-forms"
import { ProgressRing } from "./progress-ring"

type Dialog =
  | { kind: "create" }
  | { kind: "edit" | "history"; goal: GoalItem }
  | { kind: "deposit" | "withdraw"; goal: GoalItem }
  | null

function PlanText({ goal }: { goal: GoalItem }) {
  const { plan } = goal
  if (plan.kind === "done") return <>Meta alcançada!</>
  if (plan.kind === "no-date") {
    return (
      <>
        Faltam <span className="money">{formatCents(goal.targetCents - goal.savedCents)}</span>.
      </>
    )
  }
  if (plan.kind === "late") {
    return <>A data passou. Que tal escolher uma nova?</>
  }
  return (
    <>
      Para chegar lá, guarde{" "}
      <span className="money font-semibold text-foreground">{formatCents(plan.cents)}</span> por
      mês.
    </>
  )
}

function GoalCard({
  goal,
  onOpen,
  onArchive,
  onDelete,
}: {
  goal: GoalItem
  onOpen: (kind: "edit" | "history" | "deposit" | "withdraw") => void
  onArchive: () => void
  onDelete: () => void
}) {
  const percent = goalPercent(goal.savedCents, goal.targetCents)
  const archived = goal.status === "archived"
  return (
    <Card className={cn("gap-4 px-4 py-4", archived && "opacity-75")}>
      <div className="flex items-start gap-3">
        <IconChip icon={goal.icon} color={goal.color} />
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-semibold">{goal.name}</h3>
          <p className="text-sm text-muted-foreground">
            {goal.targetDate ? `Até ${formatShortDate(goal.targetDate)}` : "Sem data definida"}
            {goal.accountName ? ` · em ${goal.accountName}` : ""}
          </p>
        </div>
        {goal.status === "achieved" ? (
          <Badge className="gap-1 bg-highlight/25 font-normal text-foreground">
            <Trophy aria-hidden className="size-3" />
            Concluída
          </Badge>
        ) : null}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label={`Ações da meta ${goal.name}`}>
              <EllipsisVertical aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => onOpen("history")}>
              <History aria-hidden />
              Histórico
            </DropdownMenuItem>
            {archived ? null : (
              <DropdownMenuItem onSelect={() => onOpen("edit")}>
                <Pencil aria-hidden />
                Editar
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onSelect={onArchive}>
              {archived ? <ArchiveRestore aria-hidden /> : <Archive aria-hidden />}
              {archived ? "Restaurar" : "Arquivar"}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={onDelete}>
              <Trash2 aria-hidden />
              Excluir
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="flex items-center gap-4">
        <ProgressRing
          percent={percent}
          color={goal.color}
          label={`${percent}% da meta ${goal.name}`}
        />
        <div className="min-w-0 space-y-1">
          <p>
            <span className="money text-xl font-semibold">{formatCents(goal.savedCents)}</span>
            <span className="text-sm text-muted-foreground">
              {" "}
              de <span className="money">{formatCents(goal.targetCents)}</span>
            </span>
          </p>
          <p className="text-sm text-muted-foreground">
            <PlanText goal={goal} />
          </p>
        </div>
      </div>

      {archived ? null : (
        <div className="grid grid-cols-2 gap-2">
          <Button onClick={() => onOpen("deposit")}>
            <Plus aria-hidden data-icon="inline-start" />
            Guardar
          </Button>
          <Button
            variant="outline"
            onClick={() => onOpen("withdraw")}
            disabled={goal.savedCents <= 0n}
          >
            <Minus aria-hidden data-icon="inline-start" />
            Retirar
          </Button>
        </div>
      )}
    </Card>
  )
}

const TITLES = {
  create: "Nova meta",
  edit: "Editar meta",
  history: "Histórico",
  deposit: "Guardar na meta",
  withdraw: "Retirar da meta",
} as const

export function GoalsView({
  goals,
  accounts,
  today,
}: {
  goals: GoalItem[]
  accounts: { id: string; name: string; archived: boolean }[]
  today: string
}) {
  const [dialog, setDialog] = useState<Dialog>(null)
  const [deleting, setDeleting] = useState<GoalItem | null>(null)
  const [celebrate, setCelebrate] = useState(false)
  const endCelebration = useCallback(() => setCelebrate(false), [])
  const active = goals.filter((g) => g.status === "active")
  const achieved = goals.filter((g) => g.status === "achieved")
  const archived = goals.filter((g) => g.status === "archived")
  const totalSaved = [...active, ...achieved].reduce((a, g) => a + g.savedCents, 0n)

  function finished(message: string, goal: GoalItem | null, reached: boolean) {
    setDialog(null)
    if (reached) {
      toast.success(`Parabéns! Você concluiu a meta “${goal?.name ?? ""}”.`)
      setCelebrate(true)
    } else toast.success(message)
  }

  const newButton = (
    <Button onClick={() => setDialog({ kind: "create" })}>
      <Plus aria-hidden data-icon="inline-start" />
      Nova meta
    </Button>
  )

  const grid = (list: GoalItem[], label: string) => (
    <section aria-label={label} className="grid gap-3 md:grid-cols-2">
      {list.map((g) => (
        <GoalCard
          key={g.id}
          goal={g}
          onOpen={(kind) => setDialog({ kind, goal: g })}
          onArchive={async () => {
            const result = await callAction(
              setGoalArchivedAction({
                id: g.id,
                archived: g.status !== "archived",
              }),
            )
            if (!result.ok) toast.error(result.error)
            else toast.success(g.status === "archived" ? "Meta restaurada." : "Meta arquivada.")
          }}
          onDelete={() => setDeleting(g)}
        />
      ))}
    </section>
  )

  return (
    <div className="space-y-6">
      {active.length + achieved.length === 0 ? (
        <EmptyState
          icon={Target}
          title="Nenhuma meta ainda"
          description="Reserva de emergência, viagem, troca de celular: dê um nome, um valor e acompanhe cada passo."
          action={newButton}
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-muted-foreground">
              Guardado nas metas:{" "}
              <span className="money font-semibold text-foreground">{formatCents(totalSaved)}</span>
            </p>
            {newButton}
          </div>
          {active.length > 0 ? grid(active, "Metas em andamento") : null}
          {achieved.length > 0 ? (
            <div className="space-y-3">
              <h2 className="flex items-center gap-2 font-semibold">
                <Trophy aria-hidden className="size-4 text-highlight" />
                Concluídas ({achieved.length})
              </h2>
              {grid(achieved, "Metas concluídas")}
            </div>
          ) : null}
        </>
      )}

      {archived.length > 0 ? (
        <details className="rounded-xl border bg-card px-4 py-3">
          <summary className="cursor-pointer text-sm font-medium text-muted-foreground">
            Metas arquivadas ({archived.length})
          </summary>
          <div className="mt-3">{grid(archived, "Metas arquivadas")}</div>
        </details>
      ) : null}

      <ResponsiveDialog
        open={dialog !== null}
        onOpenChange={(open) => (open ? null : setDialog(null))}
        title={dialog ? TITLES[dialog.kind] : ""}
        description={dialog && dialog.kind !== "create" ? dialog.goal.name : undefined}
      >
        {dialog?.kind === "create" || dialog?.kind === "edit" ? (
          <GoalForm
            key={dialog.kind === "edit" ? dialog.goal.id : "new"}
            goal={dialog.kind === "edit" ? dialog.goal : null}
            accounts={accounts}
            onDone={(reached) =>
              finished(
                dialog.kind === "edit" ? "Meta atualizada." : "Meta criada!",
                dialog.kind === "edit" ? dialog.goal : null,
                reached,
              )
            }
          />
        ) : null}
        {dialog?.kind === "deposit" || dialog?.kind === "withdraw" ? (
          <ContributionForm
            key={`${dialog.goal.id}-${dialog.kind}`}
            goal={dialog.goal}
            kind={dialog.kind}
            today={today}
            onDone={(reached) =>
              finished(
                dialog.kind === "deposit" ? "Valor guardado!" : "Retirada registrada.",
                dialog.goal,
                reached,
              )
            }
          />
        ) : null}
        {dialog?.kind === "history" ? <ContributionHistory goal={dialog.goal} /> : null}
      </ResponsiveDialog>

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => (open ? null : setDeleting(null))}
        title={`Excluir “${deleting?.name ?? ""}”?`}
        description="A meta e o histórico dela serão apagados de vez. O saldo das suas contas não muda. Se quiser só tirar da lista, use Arquivar."
        confirmLabel="Excluir meta"
        onConfirm={async () => {
          if (!deleting) return
          const result = await callAction(deleteGoalAction({ id: deleting.id }))
          if (!result.ok) return result.error
          toast.success("Meta excluída.")
        }}
      />

      {celebrate ? <Celebration onEnd={endCelebration} /> : null}
    </div>
  )
}
