"use client"

import { Download, Smartphone, X } from "lucide-react"
import { useState, useSyncExternalStore } from "react"
import { ResponsiveDialog } from "@/components/shared/responsive-dialog"
import { Button } from "@/components/ui/button"
import { useInstallPrompt } from "@/hooks/use-install-prompt"
import { InstallInstructions } from "./install-instructions"

const DISMISS_KEY = "meu-saldo-install-dismissed"
const DISMISS_DAYS = 30

function dismissedRecently() {
  const at = Number(window.localStorage.getItem(DISMISS_KEY) ?? 0)
  return Date.now() - at < DISMISS_DAYS * 24 * 60 * 60 * 1000
}

const subscribeNoop = () => () => {}

/**
 * Install invitation on the home screen (spec 9: install prompt, incl. iPhone/Safari).
 * Shows only when it can help: the browser offers its install dialog, or the phone is an
 * iPhone/iPad (Safari has no dialog, so we explain the steps). "Agora não" hides it for 30 days.
 */
export function InstallBanner() {
  const { platform, installed, canPrompt, prompt } = useInstallPrompt()
  const hiddenOnLoad = useSyncExternalStore(subscribeNoop, dismissedRecently, () => true)
  const [dismissed, setDismissed] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)

  if (installed || hiddenOnLoad || dismissed) return null
  if (!canPrompt && platform !== "ios") return null

  const dismiss = () => {
    window.localStorage.setItem(DISMISS_KEY, String(Date.now()))
    setDismissed(true)
  }

  return (
    <section
      aria-label="Instalar o app"
      className="relative flex flex-col gap-3 rounded-xl border bg-primary-soft p-4 pr-12 text-primary-soft-foreground sm:flex-row sm:items-center"
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-card text-primary">
        <Smartphone aria-hidden className="size-5" />
      </span>
      <div className="flex-1 space-y-0.5">
        <p className="font-semibold">Instale o Meu Saldo</p>
        <p className="text-sm">
          Abre direto da tela inicial, em tela cheia, para anotar um gasto na hora.
        </p>
      </div>
      <div className="flex gap-2">
        {canPrompt ? (
          <Button onClick={() => void prompt()}>
            <Download aria-hidden data-icon="inline-start" />
            Instalar
          </Button>
        ) : (
          <Button onClick={() => setHelpOpen(true)}>Como instalar</Button>
        )}
        <Button variant="ghost" onClick={dismiss}>
          Agora não
        </Button>
      </div>
      <Button
        variant="ghost"
        size="icon"
        className="absolute top-2 right-2"
        aria-label="Fechar o convite para instalar"
        onClick={dismiss}
      >
        <X aria-hidden />
      </Button>
      <ResponsiveDialog
        open={helpOpen}
        onOpenChange={setHelpOpen}
        title="Instalar no iPhone"
        description="No Safari, leva só três toques."
      >
        <InstallInstructions />
      </ResponsiveDialog>
    </section>
  )
}
