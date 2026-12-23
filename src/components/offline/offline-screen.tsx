"use client"

import { Plus, WifiOff } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { Logo } from "@/components/brand/logo"
import { FormAlert } from "@/components/auth/form-alert"
import { ResponsiveDialog } from "@/components/shared/responsive-dialog"
import {
  canRecord,
  draftFromInput,
  newDraft,
  withToday,
} from "@/components/transactions/transaction-draft"
import { TransactionForm } from "@/components/transactions/transaction-form"
import { toastWaiting } from "@/components/transactions/undo-toast"
import { Button } from "@/components/ui/button"
import { addWaiting, correctWaiting, startOutbox, useWaitingEntries } from "@/lib/offline/outbox"
import type { OfflineSnapshot, WaitingEntry } from "@/lib/offline/protocol"
import { readSnapshot } from "@/lib/offline/storage"
import { WaitingList } from "./waiting-list"

type Editor = { key: number; fix: WaitingEntry | null }

/** Goes back to the page the user wanted (the offline page is shown under its address). */
function reopen() {
  if (window.location.pathname === "/offline") window.location.replace("/inicio")
  else window.location.reload()
}

/**
 * What the app shows when it is opened without internet: record a transaction with the names
 * kept on the device, and see what is waiting. No balance or past transaction exists here.
 */
export function OfflineScreen() {
  const [snapshot, setSnapshot] = useState<OfflineSnapshot | null>(null)
  const [editor, setEditor] = useState<Editor | null>(null)
  const entries = useWaitingEntries()
  const userId = snapshot?.userId ?? null

  useEffect(() => {
    readSnapshot()
      .then((found) => setSnapshot(found ?? null))
      .catch(() => undefined)
  }, [])

  // Never leaves the page under a form being filled in.
  const busy = useRef(false)
  useEffect(() => {
    busy.current = editor !== null
  }, [editor])
  useEffect(() => {
    const onOnline = () => {
      if (!busy.current) reopen()
    }
    window.addEventListener("online", onOnline)
    return () => window.removeEventListener("online", onOnline)
  }, [])
  useEffect(() => {
    if (!userId) return
    return startOutbox(userId, (outcome) => {
      if (outcome.sent > 0 && !busy.current) reopen()
    })
  }, [userId])

  const data = snapshot && canRecord(snapshot.data) ? withToday(snapshot.data) : null
  const openEditor = (fix: WaitingEntry | null) =>
    setEditor((e) => ({ key: (e?.key ?? 0) + 1, fix }))

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-8 px-6 py-12 text-center">
      <Logo />
      <div className="max-w-sm space-y-4">
        <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-primary-soft text-primary-soft-foreground">
          <WifiOff aria-hidden className="size-7" />
        </span>
        <h1 className="text-2xl">Você está sem internet</h1>
        <p className="text-muted-foreground">
          {data
            ? "Você pode lançar mesmo assim. Guardamos no aparelho e enviamos quando a conexão voltar."
            : "Para manter seus dados seguros, seus saldos e lançamentos não ficam guardados no aparelho. Assim que a conexão voltar, é só tentar de novo."}
        </p>
      </div>
      <div className="flex w-full max-w-sm flex-col gap-3">
        {data ? (
          <Button size="lg" className="h-11" onClick={() => openEditor(null)}>
            <Plus aria-hidden data-icon="inline-start" />
            Novo lançamento
          </Button>
        ) : null}
        {/* A plain link: it works even before the app's JavaScript loads. */}
        <a
          href="/inicio"
          className={
            data
              ? "inline-flex h-11 items-center justify-center rounded-lg border bg-card px-6 font-medium transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              : "inline-flex h-11 items-center justify-center rounded-lg bg-primary px-6 font-medium text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          }
        >
          Tentar de novo
        </a>
      </div>
      {entries.length > 0 ? (
        <section className="w-full max-w-sm rounded-xl border bg-card px-4 py-3 shadow-soft">
          <h2 className="text-left text-base">Aguardando internet</h2>
          <WaitingList entries={entries} onFix={openEditor} />
        </section>
      ) : null}
      <ResponsiveDialog
        open={editor !== null}
        onOpenChange={(next) => (next ? null : setEditor(null))}
        title={editor?.fix ? "Corrigir lançamento" : "Novo lançamento"}
        description="Fica guardado no aparelho até a internet voltar."
      >
        {data && editor && userId ? (
          <>
            {editor.fix?.error ? <FormAlert className="mb-4">{editor.fix.error}</FormAlert> : null}
            <TransactionForm
              key={editor.key}
              data={{ ...data, suggestions: [] }}
              initial={editor.fix ? draftFromInput(editor.fix.values) : newDraft(data)}
              onDone={() => setEditor(null)}
              onCreate={async (values) => {
                try {
                  if (editor.fix) await correctWaiting(editor.fix, values)
                  else toastWaiting(await addWaiting(userId, values))
                  return null
                } catch {
                  return "Este navegador não deixou guardar o lançamento no aparelho."
                }
              }}
            />
          </>
        ) : null}
      </ResponsiveDialog>
    </main>
  )
}
