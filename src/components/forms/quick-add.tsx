"use client"

import { Plus } from "lucide-react"
import { createContext, use, useCallback, useEffect, useMemo, useState } from "react"
import { FormAlert } from "@/components/auth/form-alert"
import { ResponsiveDialog } from "@/components/shared/responsive-dialog"
import {
  type TransactionDraft,
  TransactionForm,
  type TransactionKind,
} from "@/components/transactions/transaction-form"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import {
  getTransactionFormDataAction,
  type TransactionFormData,
} from "@/server/actions/transactions"

type OpenOptions = {
  type?: TransactionKind
  accountId?: string
  cardId?: string
  /** Opens with "Repetir: todo mês" already chosen ("Nova recorrência"). */
  repeat?: boolean
  edit?: TransactionDraft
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

function newDraft(data: TransactionFormData, options: OpenOptions): TransactionDraft {
  const active = data.accounts.filter((a) => !a.archived)
  const preferred =
    active.find((a) => a.id === options.accountId) ??
    active.find((a) => a.id === data.lastAccountId) ??
    active[0]
  const type = options.type ?? "expense"
  // The card asked for, or the last one used when nothing else was asked for.
  const activeCards = data.cards.filter((c) => !c.archived)
  const card =
    type === "expense"
      ? (activeCards.find((c) => c.id === options.cardId) ??
        (options.accountId ? undefined : activeCards.find((c) => c.id === data.lastCardId)) ??
        (preferred ? undefined : activeCards[0]))
      : undefined
  return {
    type,
    amountCents: 0n,
    date: data.today,
    description: "",
    notes: "",
    tags: [],
    status: "paid",
    categoryId: null,
    accountId: preferred?.id ?? null,
    creditCardId: card?.id ?? null,
    installments: 1,
    repeat: options.repeat ? "monthly-1" : "none",
    fromAccountId: preferred?.id ?? null,
    toAccountId: active.find((a) => a.id !== preferred?.id)?.id ?? null,
  }
}

/**
 * Global "new transaction" entry point (spec 2): the mobile "+" button, the desktop button and
 * the `N` shortcut open the same form, focused on the amount. Also used to edit a transaction.
 * The form's data (accounts, categories, previous descriptions) loads when it opens.
 */
export function QuickAddProvider({ children }: { children: React.ReactNode }) {
  const [options, setOptions] = useState<OpenOptions | null>(null)
  const [data, setData] = useState<TransactionFormData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [session, setSession] = useState(0)

  const open = useCallback((opts: OpenOptions = {}) => {
    setOptions(opts)
    setError(null)
    setSession((s) => s + 1)
  }, [])
  const close = useCallback(() => setOptions(null), [])
  const isOpen = options !== null

  useEffect(() => {
    if (session === 0) return
    let cancelled = false
    getTransactionFormDataAction().then((result) => {
      if (cancelled) return
      if (result.ok) setData(result.data)
      else setError(result.error)
    })
    return () => {
      cancelled = true
    }
  }, [session])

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

  return (
    <QuickAddContext value={value}>
      {children}
      <ResponsiveDialog
        open={isOpen}
        onOpenChange={(next) => (next ? null : close())}
        title={editing ? "Editar lançamento" : "Novo lançamento"}
        description={editing ? undefined : "Registre uma despesa, receita ou transferência."}
      >
        {error ? (
          <FormAlert>{error}</FormAlert>
        ) : data && options ? (
          <TransactionForm
            key={session}
            data={data}
            initial={options.edit ?? newDraft(data, options)}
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
