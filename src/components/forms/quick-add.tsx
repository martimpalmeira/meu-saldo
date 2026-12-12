"use client"

import { Plus } from "lucide-react"
import { createContext, use, useCallback, useEffect, useMemo, useState } from "react"
import { ResponsiveDialog } from "@/components/shared/responsive-dialog"
import { Button } from "@/components/ui/button"

type QuickAddContextValue = {
  open: () => void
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
    target.closest("[role='dialog']") !== null
  )
}

/**
 * Global "new transaction" entry point: the mobile "+" button, the desktop button and the
 * `N` keyboard shortcut all open the same form. The real form arrives in Fase 3.
 */
export function QuickAddProvider({ children }: { children: React.ReactNode }) {
  const [isOpen, setIsOpen] = useState(false)
  const open = useCallback(() => setIsOpen(true), [])
  const close = useCallback(() => setIsOpen(false), [])

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key.toLowerCase() !== "n") return
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return
      if (isTypingTarget(event.target)) return
      event.preventDefault()
      setIsOpen(true)
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])

  const value = useMemo(() => ({ open, close, isOpen }), [open, close, isOpen])

  return (
    <QuickAddContext value={value}>
      {children}
      <ResponsiveDialog
        open={isOpen}
        onOpenChange={setIsOpen}
        title="Novo lançamento"
        description="Registre uma despesa, receita ou transferência."
      >
        <div className="flex flex-col items-center gap-3 py-6 text-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-primary-soft text-primary-soft-foreground">
            <Plus className="size-6" aria-hidden />
          </span>
          <p className="max-w-xs text-sm text-muted-foreground">
            Em breve você vai registrar seus gastos por aqui, em poucos toques.
          </p>
          <Button variant="outline" onClick={close}>
            Fechar
          </Button>
        </div>
      </ResponsiveDialog>
    </QuickAddContext>
  )
}

/** Button that opens the quick-add form. */
export function QuickAddButton({
  children = "Novo lançamento",
  ...props
}: React.ComponentProps<typeof Button>) {
  const { open } = useQuickAdd()
  return (
    <Button onClick={open} {...props}>
      <Plus aria-hidden data-icon="inline-start" />
      {children}
    </Button>
  )
}
