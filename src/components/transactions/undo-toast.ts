"use client"

import { toast } from "sonner"
import { discardWaiting } from "@/lib/offline/outbox"
import type { InstallmentScope } from "@/lib/validators/transactions"
import { callAction } from "@/lib/offline/call-action"
import { deleteTransactionsAction, restoreTransactionsAction } from "@/server/actions/transactions"

/** Toast after deleting, with "Desfazer" (spec 2). */
export function toastDeleted(ids: string[], message = "Lançamento excluído.") {
  toast.success(message, {
    duration: 8000,
    action: {
      label: "Desfazer",
      onClick: async () => {
        const result = await callAction(restoreTransactionsAction({ ids }))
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
        const result = await callAction(deleteTransactionsAction({ ids, scope }))
        if (result.ok) toast.success("Lançamento desfeito.")
        else toast.error(result.error)
      },
    },
  })
}

/** Toast for an entry kept on the device until the internet returns; "Desfazer" drops it. */
export function toastWaiting(clientId: string) {
  toast.info("Guardado no aparelho. Enviamos assim que a internet voltar.", {
    duration: 6000,
    action: {
      label: "Desfazer",
      onClick: async () => {
        if (await discardWaiting(clientId)) toast.success("Lançamento desfeito.")
        else toast.info("Esse lançamento já foi enviado. Você pode excluí-lo em Transações.")
      },
    },
  })
}
