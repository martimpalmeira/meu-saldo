"use client"

import {
  Archive,
  ArchiveRestore,
  CreditCard,
  EllipsisVertical,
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
import { formatShortDate } from "@/lib/dates"
import { invoiceLabel } from "@/lib/invoice"
import { formatCents } from "@/lib/money"
import { cn } from "@/lib/utils"
import { callAction } from "@/lib/offline/call-action"
import {
  createCreditCardAction,
  deleteCreditCardAction,
  setCreditCardArchivedAction,
  updateCreditCardAction,
} from "@/server/actions/credit-cards"
import type { CardOverview, CreditCardRow } from "@/server/data/credit-cards"
import { CardForm } from "./card-form"
import { InvoiceStatusBadge } from "./invoice-status-badge"
import { LimitBar } from "./limit-bar"

type Dialog = { kind: "create" } | { kind: "edit"; card: CreditCardRow } | null

function CardTile({
  overview,
  onEdit,
  onDelete,
}: {
  overview: CardOverview
  onEdit: () => void
  onDelete: () => void
}) {
  const { card, current, toPay } = overview
  const archived = card.archivedAt !== null
  return (
    <Card className={cn("gap-4 px-4 py-4", archived && "opacity-75")}>
      <div className="flex items-start gap-3">
        <IconChip icon={card.icon} color={card.color} />
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-semibold">
            <Link
              href={`/cartoes/${card.id}` as never}
              className="after:absolute after:inset-0 hover:underline focus-visible:outline-none"
            >
              {card.name}
            </Link>
          </h3>
          <p className="text-sm text-muted-foreground">
            Fecha dia {card.closingDay} · vence dia {card.dueDay}
          </p>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="relative z-10"
              aria-label={`Ações do cartão ${card.name}`}
            >
              <EllipsisVertical aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={onEdit}>
              <Pencil aria-hidden />
              Editar
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={async () => {
                const result = await callAction(
                  setCreditCardArchivedAction({
                    id: card.id,
                    archived: !archived,
                  }),
                )
                if (result.ok)
                  toast.success(
                    archived
                      ? "Cartão restaurado."
                      : "Cartão arquivado. O histórico continua guardado.",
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
      </div>

      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            Fatura atual <InvoiceStatusBadge status={current.status} />
          </p>
          <p className="money text-2xl font-semibold">{formatCents(current.totalCents)}</p>
        </div>
        <p className="text-right text-sm text-muted-foreground">
          Fecha em {formatShortDate(current.closingDate)}
          <br />
          Vence em {formatShortDate(current.dueDate)}
        </p>
      </div>

      {toPay ? (
        <p className="rounded-lg bg-warning/10 px-3 py-2 text-sm">
          {invoiceLabel(toPay.referenceMonth)}: falta pagar{" "}
          <span className="money font-semibold">{formatCents(toPay.remainingCents)}</span>, vence em{" "}
          {formatShortDate(toPay.dueDate)}.
        </p>
      ) : null}

      <LimitBar limitCents={card.limitCents} usedCents={overview.usedCents} />
    </Card>
  )
}

export function CardsView({
  overviews,
  accounts,
}: {
  overviews: CardOverview[]
  accounts: { id: string; name: string }[]
}) {
  const [dialog, setDialog] = useState<Dialog>(null)
  const [deleting, setDeleting] = useState<CreditCardRow | null>(null)
  const active = overviews.filter((o) => !o.card.archivedAt)
  const archived = overviews.filter((o) => o.card.archivedAt)

  const newButton = (
    <Button onClick={() => setDialog({ kind: "create" })}>
      <Plus aria-hidden data-icon="inline-start" />
      Novo cartão
    </Button>
  )

  const tiles = (list: CardOverview[]) =>
    list.map((o) => (
      <div key={o.card.id} className="relative">
        <CardTile
          overview={o}
          onEdit={() => setDialog({ kind: "edit", card: o.card })}
          onDelete={() => setDeleting(o.card)}
        />
      </div>
    ))

  return (
    <div className="space-y-6">
      {active.length === 0 ? (
        <EmptyState
          icon={CreditCard}
          title="Nenhum cartão cadastrado"
          description="Adicione seu cartão de crédito para acompanhar faturas, limite e parcelas."
          action={newButton}
        />
      ) : (
        <>
          <div className="flex flex-wrap justify-end gap-2">
            <QuickAddButton cardId={active[0]!.card.id} variant="outline">
              Nova compra
            </QuickAddButton>
            {newButton}
          </div>
          <section aria-label="Cartões ativos" className="grid gap-3 md:grid-cols-2">
            {tiles(active)}
          </section>
        </>
      )}

      {archived.length > 0 ? (
        <details className="rounded-xl border bg-card px-4 py-3">
          <summary className="cursor-pointer text-sm font-medium text-muted-foreground">
            Cartões arquivados ({archived.length})
          </summary>
          <div className="mt-3 grid gap-3 md:grid-cols-2">{tiles(archived)}</div>
        </details>
      ) : null}

      <ResponsiveDialog
        open={dialog !== null}
        onOpenChange={(open) => (open ? null : setDialog(null))}
        title={dialog?.kind === "edit" ? "Editar cartão" : "Novo cartão"}
        description="Com o dia de fechamento e de vencimento, a gente monta as faturas."
      >
        {dialog ? (
          <CardForm
            key={dialog.kind === "edit" ? dialog.card.id : "new"}
            accounts={accounts}
            submitLabel={dialog.kind === "edit" ? "Salvar" : "Criar cartão"}
            defaultValues={
              dialog.kind === "edit"
                ? {
                    name: dialog.card.name,
                    limitCents: dialog.card.limitCents,
                    closingDay: dialog.card.closingDay,
                    dueDay: dialog.card.dueDay,
                    defaultPaymentAccountId: dialog.card.defaultPaymentAccountId,
                    color: dialog.card.color,
                    icon: asIconKey(dialog.card.icon),
                  }
                : undefined
            }
            onSubmit={(values) =>
              dialog.kind === "edit"
                ? updateCreditCardAction({ ...values, id: dialog.card.id })
                : createCreditCardAction(values)
            }
            onDone={() => {
              toast.success(dialog.kind === "edit" ? "Cartão atualizado." : "Cartão criado!")
              setDialog(null)
            }}
          />
        ) : null}
      </ResponsiveDialog>

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => (open ? null : setDeleting(null))}
        title={`Excluir “${deleting?.name ?? ""}”?`}
        description="O cartão será apagado de vez. Se quiser só tirar da lista e manter o histórico, use Arquivar."
        confirmLabel="Excluir cartão"
        onConfirm={async () => {
          if (!deleting) return
          const result = await callAction(deleteCreditCardAction({ id: deleting.id }))
          if (!result.ok) return result.error
          toast.success("Cartão excluído.")
        }}
      />
    </div>
  )
}
