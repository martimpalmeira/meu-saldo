"use client"

import { Pencil, Trash2 } from "lucide-react"
import { useEffect, useState } from "react"
import { toast } from "sonner"
import { SignedAmount } from "@/components/transactions/signed-amount"
import { Button } from "@/components/ui/button"
import { formatShortDate } from "@/lib/dates"
import { discardWaiting } from "@/lib/offline/outbox"
import type { OfflineFormData, WaitingEntry } from "@/lib/offline/protocol"
import { readSnapshot } from "@/lib/offline/storage"

const FALLBACK = { expense: "Despesa", income: "Receita", transfer: "Transferência" } as const

function describe(entry: WaitingEntry, data: OfflineFormData | null) {
  const { values } = entry
  const account = (id: string | null) => data?.accounts.find((a) => a.id === id)?.name
  if (values.type === "transfer") {
    const [from, to] = [account(values.fromAccountId), account(values.toAccountId)]
    return {
      title: values.description || FALLBACK.transfer,
      detail: from && to ? `${from} para ${to}` : null,
    }
  }
  const category = data?.categories.find((c) => c.id === values.categoryId)?.name
  const card =
    values.type === "expense"
      ? data?.cards.find((c) => c.id === values.creditCardId)?.name
      : undefined
  const parts = values.description ? [category] : []
  const installments =
    values.type === "expense" && values.installments > 1 ? `${values.installments}x` : undefined
  return {
    title: values.description || category || FALLBACK[values.type],
    detail:
      [...parts, card ?? account(values.accountId), installments].filter(Boolean).join(" · ") ||
      null,
  }
}

/** Entries still on the device: what each one is, what is wrong with it, fix or delete. */
export function WaitingList({
  entries,
  onFix,
}: {
  entries: WaitingEntry[]
  onFix: (entry: WaitingEntry) => void
}) {
  const [data, setData] = useState<OfflineFormData | null>(null)
  useEffect(() => {
    let cancelled = false
    readSnapshot()
      .then((snapshot) => {
        if (!cancelled) setData(snapshot?.data ?? null)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <ul className="divide-y" aria-label="Lançamentos aguardando internet">
      {entries.map((entry) => {
        const { title, detail } = describe(entry, data)
        return (
          <li key={entry.clientId} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3">
            <div className="min-w-0 flex-1 text-left">
              <p className="truncate font-medium">{title}</p>
              <p className="text-sm text-muted-foreground">
                {formatShortDate(entry.values.date)}
                {detail ? ` · ${detail}` : ""}
              </p>
            </div>
            <SignedAmount kind={entry.values.type} cents={entry.values.amountCents} />
            <div className="flex">
              {entry.error ? (
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Corrigir ${title}`}
                  onClick={() => onFix(entry)}
                >
                  <Pencil aria-hidden />
                </Button>
              ) : null}
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Excluir ${title}`}
                onClick={async () => {
                  if (await discardWaiting(entry.clientId)) toast.success("Lançamento excluído.")
                  else toast.info("Esse lançamento já foi enviado. Veja em Transações.")
                }}
              >
                <Trash2 aria-hidden />
              </Button>
            </div>
            {entry.error ? (
              <p className="w-full text-left text-sm text-negative">
                Não foi possível enviar: {entry.error}
              </p>
            ) : null}
          </li>
        )
      })}
    </ul>
  )
}
