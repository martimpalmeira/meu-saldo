"use client"

import { toast } from "sonner"
import type { InstallmentScope } from "@/lib/validators/transactions"
import { deleteTransactionsAction, restoreTransactionsAction } from "@/server/actions/transactions"

/** Toast after deleting, with "Desfazer" (spec 2). */
export function toastDeleted(ids: string[], message = "Lançamento excluído.") {
  toast.success(message, {
    duration: 8000,
    action: {
      label: "Desfazer",
      onClick: async () => {
        const result = await restoreTransactionsAction({ ids })
        if (result.ok) toast.success("Pronto, voltou para a lista.")
        else toast.error(result.error)
      },
    },
  })
}

/**
 * Toast after creating, with "Desfazer" that removes what was just created ("following" also
 * ends the recurring rule created with it).
 */
export function toastCreated(ids: string[], message: string, scope: InstallmentScope = "single") {
  toast.success(message, {
    duration: 6000,
    action: {
      label: "Desfazer",
      onClick: async () => {
        const result = await deleteTransactionsAction({ ids, scope })
        if (result.ok) toast.success("Lançamento desfeito.")
        else toast.error(result.error)
      },
    },
  })
}
