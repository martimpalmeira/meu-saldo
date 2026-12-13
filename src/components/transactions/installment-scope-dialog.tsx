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

/** Asks which installments an edit or deletion applies to (spec 6.3). */
export function InstallmentScopeDialog({
  action,
  number,
  total,
  onChoose,
  onCancel,
}: {
  action: "save" | "delete" | null
  number: number
  total: number
  onChoose: (scope: InstallmentScope) => void
  onCancel: () => void
}) {
  const verb = action === "delete" ? "Excluir" : "Alterar"
  return (
    <AlertDialog open={action !== null} onOpenChange={(open) => (open ? null : onCancel())}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{verb} compra parcelada</AlertDialogTitle>
          <AlertDialogDescription>
            Esta é a parcela {number} de {total}. Quais parcelas você quer{" "}
            {action === "delete" ? "excluir" : "alterar"}?
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="grid gap-2">
          <Button variant="outline" onClick={() => onChoose("single")}>
            Só esta parcela
          </Button>
          {number < total ? (
            <Button variant="outline" onClick={() => onChoose("following")}>
              Esta e as próximas
            </Button>
          ) : null}
          <Button variant="outline" onClick={() => onChoose("all")}>
            Todas as parcelas
          </Button>
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
