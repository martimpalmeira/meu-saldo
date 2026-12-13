"use client"

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import type { InstallmentScope } from "@/lib/validators/transactions"

type Target =
  { kind: "installment"; number: number; total: number } | { kind: "recurrence"; label: string }

/**
 * Asks which installments (spec 6.3) or which occurrences of a recurrence (spec 6.4) an edit or
 * deletion applies to.
 */
export function InstallmentScopeDialog({
  action,
  target,
  onChoose,
  onCancel,
}: {
  action: "save" | "delete" | null
  target: Target
  onChoose: (scope: InstallmentScope) => void
  onCancel: () => void
}) {
  const deleting = action === "delete"
  const verb = deleting ? "excluir" : "alterar"
  const options: { scope: InstallmentScope; label: string; hint?: string }[] =
    target.kind === "installment"
      ? [
          { scope: "single", label: "Só esta parcela" },
          ...(target.number < target.total
            ? [{ scope: "following" as const, label: "Esta e as próximas" }]
            : []),
          { scope: "all", label: "Todas as parcelas" },
        ]
      : [
          { scope: "single", label: "Só esta" },
          {
            scope: "following",
            label: "Esta e as próximas",
            hint: deleting ? "A recorrência é encerrada." : "As próximas já saem com a mudança.",
          },
          {
            scope: "all",
            label: "Todas as futuras",
            hint: deleting
              ? "Também as pendentes de antes. A recorrência é encerrada."
              : "Também as pendentes de antes; as já pagas ficam como estão.",
          },
        ]
  return (
    <AlertDialog open={action !== null} onOpenChange={(open) => (open ? null : onCancel())}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {deleting ? "Excluir" : "Alterar"}{" "}
            {target.kind === "installment" ? "compra parcelada" : "lançamento recorrente"}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {target.kind === "installment"
              ? `Esta é a parcela ${target.number} de ${target.total}. Quais parcelas você quer ${verb}?`
              : `Este lançamento se repete (${target.label.toLocaleLowerCase("pt-BR")}). Quais você quer ${verb}?`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="grid gap-2">
          {options.map((o) => (
            <Button
              key={o.scope}
              variant="outline"
              className="h-auto min-h-10 flex-col gap-0.5 py-2"
              onClick={() => onChoose(o.scope)}
            >
              {o.label}
              {o.hint ? (
                <span className="text-xs font-normal whitespace-normal text-muted-foreground">
                  {o.hint}
                </span>
              ) : null}
            </Button>
          ))}
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
