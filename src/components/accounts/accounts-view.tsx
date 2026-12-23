"use client"

import {
  Archive,
  ArchiveRestore,
  EllipsisVertical,
  Landmark,
  ListOrdered,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react"
import Link from "next/link"
import { useState } from "react"
import { toast } from "sonner"
import { QuickAddButton } from "@/components/forms/quick-add"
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
import { asIconKey } from "@/lib/catalog/icons"
import { ACCOUNT_TYPES } from "@/lib/catalog/labels"
import { formatCents } from "@/lib/money"
import { cn } from "@/lib/utils"
import { callAction } from "@/lib/offline/call-action"
import {
  createAccountAction,
  deleteAccountAction,
  setAccountArchivedAction,
  updateAccountAction,
} from "@/server/actions/accounts"
import type { AccountRow } from "@/server/data/accounts"
import { AccountForm } from "./account-form"

export type Balance = { current: bigint; projected: bigint }

type Dialog = { kind: "create" } | { kind: "edit"; account: AccountRow } | null

function Money({ cents, className }: { cents: bigint; className?: string }) {
  return (
    <span className={cn("money font-semibold", cents < 0n && "text-negative", className)}>
      {formatCents(cents)}
    </span>
  )
}

function AccountCard({
  account,
  balance,
  onEdit,
  onDelete,
}: {
  account: AccountRow
  balance: Balance
  onEdit: () => void
  onDelete: () => void
}) {
  const archived = !!account.archivedAt
  const statementHref = `/transacoes?conta=${account.id}&periodo=tudo`
  return (
    <Card className={cn("flex-row items-center gap-3 px-4 py-4", archived && "opacity-75")}>
      <IconChip icon={account.icon} color={account.color} />
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2 font-medium">
          <span className="truncate">{account.name}</span>
          {!account.includeInTotal ? (
            <Badge variant="secondary" className="font-normal">
              Fora do total
            </Badge>
          ) : null}
        </p>
        <p className="text-sm text-muted-foreground">{ACCOUNT_TYPES[account.type].label}</p>
      </div>
      <div className="text-right">
        <span className="sr-only">Saldo atual: </span>
        <Money cents={balance.current} className="text-base" />
        {balance.projected !== balance.current ? (
          <p className="text-xs text-muted-foreground">
            Previsto: <Money cents={balance.projected} className="font-medium" />
          </p>
        ) : null}
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label={`Ações da conta ${account.name}`}>
            <EllipsisVertical aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem asChild>
            <Link href={statementHref as never}>
              <ListOrdered aria-hidden />
              Ver lançamentos
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={onEdit}>
            <Pencil aria-hidden />
            Editar
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={async () => {
              const result = await callAction(
                setAccountArchivedAction({ id: account.id, archived: !archived }),
              )
              if (result.ok)
                toast.success(
                  archived
                    ? "Conta restaurada."
                    : "Conta arquivada. O histórico continua guardado.",
                )
              else toast.error(result.error)
            }}
          >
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
    </Card>
  )
}

const ZERO: Balance = { current: 0n, projected: 0n }

export function AccountsView({
  accounts,
  balances,
  totals,
}: {
  accounts: AccountRow[]
  balances: Record<string, Balance>
  totals: Balance
}) {
  const [dialog, setDialog] = useState<Dialog>(null)
  const [deleting, setDeleting] = useState<AccountRow | null>(null)
  const active = accounts.filter((a) => !a.archivedAt)
  const archived = accounts.filter((a) => a.archivedAt)

  const newButton = (
    <Button onClick={() => setDialog({ kind: "create" })}>
      <Plus aria-hidden data-icon="inline-start" />
      Nova conta
    </Button>
  )

  return (
    <div className="space-y-6">
      {active.length === 0 ? (
        <EmptyState
          icon={Landmark}
          title="Você ainda não tem contas"
          description="Cadastre a conta do seu banco ou a sua carteira para acompanhar o saldo."
          action={newButton}
        />
      ) : (
        <>
          <Card className="flex-row flex-wrap items-center justify-between gap-3 px-4 py-4">
            <div>
              <p className="text-sm text-muted-foreground">Saldo total</p>
              <Money cents={totals.current} className="text-2xl" />
              <p className="text-sm text-muted-foreground">
                Previsto no fim do mês: <Money cents={totals.projected} className="font-medium" />
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {active.length >= 2 ? (
                <QuickAddButton kind="transfer" variant="outline">
                  Transferir
                </QuickAddButton>
              ) : null}
              {newButton}
            </div>
          </Card>
          <section aria-label="Contas ativas" className="grid gap-3 md:grid-cols-2">
            {active.map((account) => (
              <AccountCard
                key={account.id}
                account={account}
                balance={balances[account.id] ?? ZERO}
                onEdit={() => setDialog({ kind: "edit", account })}
                onDelete={() => setDeleting(account)}
              />
            ))}
          </section>
        </>
      )}

      {archived.length > 0 ? (
        <details className="group rounded-xl border bg-card px-4 py-3">
          <summary className="cursor-pointer text-sm font-medium text-muted-foreground">
            Contas arquivadas ({archived.length})
          </summary>
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            {archived.map((account) => (
              <AccountCard
                key={account.id}
                account={account}
                balance={balances[account.id] ?? ZERO}
                onEdit={() => setDialog({ kind: "edit", account })}
                onDelete={() => setDeleting(account)}
              />
            ))}
          </div>
        </details>
      ) : null}

      <ResponsiveDialog
        open={dialog !== null}
        onOpenChange={(open) => (open ? null : setDialog(null))}
        title={dialog?.kind === "edit" ? "Editar conta" : "Nova conta"}
        description="Bancos, carteira, poupança ou investimentos."
      >
        {dialog ? (
          <AccountForm
            key={dialog.kind === "edit" ? dialog.account.id : "new"}
            submitLabel={dialog.kind === "edit" ? "Salvar" : "Criar conta"}
            balanceLabel={dialog.kind === "edit" ? "Saldo inicial" : "Saldo atual"}
            defaultValues={
              dialog.kind === "edit"
                ? {
                    name: dialog.account.name,
                    type: dialog.account.type,
                    initialBalanceCents: dialog.account.initialBalanceCents,
                    color: dialog.account.color,
                    icon: asIconKey(dialog.account.icon),
                    includeInTotal: dialog.account.includeInTotal,
                  }
                : undefined
            }
            onSubmit={(values) =>
              dialog.kind === "edit"
                ? updateAccountAction({ ...values, id: dialog.account.id })
                : createAccountAction(values)
            }
            onDone={() => {
              toast.success(dialog.kind === "edit" ? "Conta atualizada." : "Conta criada!")
              setDialog(null)
            }}
          />
        ) : null}
      </ResponsiveDialog>

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => (open ? null : setDeleting(null))}
        title={`Excluir “${deleting?.name ?? ""}”?`}
        description="A conta será apagada de vez. Se quiser só tirar da lista e manter o histórico, use Arquivar."
        confirmLabel="Excluir conta"
        onConfirm={async () => {
          if (!deleting) return
          const result = await callAction(deleteAccountAction({ id: deleting.id }))
          if (!result.ok) return result.error
          toast.success("Conta excluída.")
        }}
      />
    </div>
  )
}
