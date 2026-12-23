"use client"

import { Plus } from "lucide-react"
import { useRouter } from "next/navigation"
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState } from "react"
import { FormAlert } from "@/components/auth/form-alert"
import { ResponsiveDialog } from "@/components/shared/responsive-dialog"
import {
  canRecord,
  draftFromInput,
  newDraft,
  type NewDraftOptions,
  withToday,
} from "@/components/transactions/transaction-draft"
import {
  type TransactionDraft,
  TransactionForm,
  type TransactionKind,
} from "@/components/transactions/transaction-form"
import { toastCreated, toastWaiting } from "@/components/transactions/undo-toast"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { OFFLINE_ERROR, onDataChanged, UNREACHABLE_ERROR } from "@/lib/offline/call-action"
import { correctWaiting, createOrWait } from "@/lib/offline/outbox"
import type { WaitingEntry } from "@/lib/offline/protocol"
import { readSnapshot, saveSnapshot } from "@/lib/offline/storage"
import type { TransactionInput } from "@/lib/validators/transactions"
import type { TransactionFormData } from "@/server/data/transaction-form"

type OpenOptions = NewDraftOptions & {
  edit?: TransactionDraft
  /** Corrects an entry that is still on the device because the server refused it. */
  waiting?: WaitingEntry
}

type QuickAddContextValue = {
  open: (options?: OpenOptions) => void
  close: () => void
  isOpen: boolean
}

const QuickAddContext = createContext<QuickAddContextValue | null>(null)

export function useQuickAdd() {
  const ctx = use(QuickAddContext)
  if (!ctx) throw new Error("useQuickAdd must be used inside <QuickAddProvider>")
  return ctx
}

function isTypingTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName
  return (
    target.isContentEditable ||
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    target.closest("[role='dialog'], [role='alertdialog']") !== null
  )
}

const SUCCESS: Record<TransactionKind, string> = {
  expense: "Despesa registrada!",
  income: "Receita registrada!",
  transfer: "Transferência registrada!",
}

const SIGNED_OUT = "signed-out"

/** Fresh form data; what the offline form needs is kept on the device (never the suggestions). */
async function fetchFormData(userId: string): Promise<TransactionFormData> {
  const response = await fetch("/api/lancamentos", { cache: "no-store" })
  if (response.status === 401) throw new Error(SIGNED_OUT)
  if (!response.ok) throw new Error("unavailable")
  const data = (await response.json()) as TransactionFormData
  const { suggestions: _suggestions, ...names } = data
  void saveSnapshot({ userId, data: names }).catch(() => undefined)
  return data
}

/** The names kept on the device, for when there is no connection. */
async function storedFormData(userId: string): Promise<TransactionFormData | null> {
  const snapshot = await readSnapshot().catch(() => undefined)
  return snapshot?.userId === userId ? { ...snapshot.data, suggestions: [] } : null
}

/**
 * Global "new transaction" entry point (spec 2): the mobile "+" button, the desktop button and
 * the `N` shortcut open the same form, focused on the amount. Also used to edit a transaction.
 * The form's data (accounts, categories, previous descriptions) loads right after the page, so
 * the form opens at once, and is refreshed every time it opens. Without connection it uses the
 * names kept on the device.
 */
export function QuickAddProvider({
  userId,
  children,
}: {
  userId: string
  children: React.ReactNode
}) {
  const router = useRouter()
  const [options, setOptions] = useState<OpenOptions | null>(null)
  const [data, setData] = useState<TransactionFormData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [session, setSession] = useState(0)
  /** Last opening whose data arrived (or could not be loaded). */
  const [settled, setSettled] = useState(0)

  /** Something changed since `data` was loaded: the next opening waits for fresh data. */
  const stale = useRef(false)

  const open = useCallback((opts: OpenOptions = {}) => {
    if (stale.current) setData(null)
    setOptions(opts)
    setError(null)
    setSession((s) => s + 1)
  }, [])
  const close = useCallback(() => setOptions(null), [])
  const isOpen = options !== null

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        const fresh = await fetchFormData(userId)
        if (cancelled) return
        stale.current = false
        setData(fresh)
        setSettled(session)
      } catch (cause) {
        // Session 0 is the silent load after the page: nobody is waiting for it.
        if (cancelled || session === 0) return
        if (cause instanceof Error && cause.message === SIGNED_OUT) {
          router.push("/entrar")
          return
        }
        const stored = await storedFormData(userId)
        if (cancelled) return
        setSettled(session)
        if (stored) setData((current) => current ?? stored)
        else setError(navigator.onLine ? UNREACHABLE_ERROR : OFFLINE_ERROR)
      }
    }
    if (session > 0) {
      void load()
      return () => {
        cancelled = true
      }
    }
    // After the page is ready, without competing with it.
    const timer = setTimeout(load, 300)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [session, userId, router])

  // A new account, card or category must be known by the form, and by the device in case the
  // connection drops next.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const stop = onDataChanged(() => {
      stale.current = true
      clearTimeout(timer)
      timer = setTimeout(() => {
        fetchFormData(userId)
          .then((fresh) => {
            stale.current = false
            setData(fresh)
          })
          .catch(() => undefined)
      }, 500)
    })
    return () => {
      stop()
      clearTimeout(timer)
    }
  }, [userId])

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key.toLowerCase() !== "n") return
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return
      if (isTypingTarget(event.target)) return
      event.preventDefault()
      open()
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [open])

  const value = useMemo(() => ({ open, close, isOpen }), [open, close, isOpen])
  const editing = Boolean(options?.edit)
  const waiting = options?.waiting
  // "Create an account first" is only said with data loaded for this opening: the first account
  // may have just been created.
  const ready = data !== null && (canRecord(data) || settled === session)

  async function create(values: TransactionInput) {
    if (waiting) {
      try {
        await correctWaiting(waiting, values)
        return null
      } catch {
        return "Este navegador não deixou guardar o lançamento no aparelho."
      }
    }
    const outcome = await createOrWait(userId, values)
    if (outcome.status === "error") return outcome.error
    if (outcome.status === "waiting") toastWaiting(outcome.clientId)
    else if (values.type !== "transfer" && values.repeat) {
      toastCreated(outcome.ids, "Recorrência criada!", "following")
    } else toastCreated(outcome.ids, SUCCESS[values.type])
    return null
  }

  return (
    <QuickAddContext value={value}>
      {children}
      <ResponsiveDialog
        open={isOpen}
        onOpenChange={(next) => (next ? null : close())}
        title={editing ? "Editar lançamento" : waiting ? "Corrigir lançamento" : "Novo lançamento"}
        description={editing ? undefined : "Registre uma despesa, receita ou transferência."}
      >
        {waiting?.error ? <FormAlert className="mb-4">{waiting.error}</FormAlert> : null}
        {error && !data ? (
          <FormAlert>{error}</FormAlert>
        ) : ready && options ? (
          <TransactionForm
            key={session}
            data={withToday(data)}
            initial={
              options.edit ??
              (waiting ? draftFromInput(waiting.values) : newDraft(withToday(data), options))
            }
            onCreate={create}
            onDone={close}
          />
        ) : (
          <div className="space-y-4" aria-busy="true" aria-label="Carregando">
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-12 w-full" />
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {Array.from({ length: 8 }, (_, i) => (
                <Skeleton key={i} className="h-18" />
              ))}
            </div>
          </div>
        )}
      </ResponsiveDialog>
    </QuickAddContext>
  )
}

/** Button that opens the quick-add form. */
export function QuickAddButton({
  children = "Novo lançamento",
  kind,
  accountId,
  cardId,
  repeat,
  ...props
}: React.ComponentProps<typeof Button> & {
  kind?: TransactionKind
  accountId?: string
  cardId?: string
  repeat?: boolean
}) {
  const { open } = useQuickAdd()
  return (
    <Button onClick={() => open({ type: kind, accountId, cardId, repeat })} {...props}>
      <Plus aria-hidden data-icon="inline-start" />
      {children}
    </Button>
  )
}
