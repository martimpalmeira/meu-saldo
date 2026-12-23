"use client"

import { CircleAlert, CloudUpload, WifiOff } from "lucide-react"
import { useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import { toast } from "sonner"
import { useQuickAdd } from "@/components/forms/quick-add"
import { ResponsiveDialog } from "@/components/shared/responsive-dialog"
import { Button } from "@/components/ui/button"
import { sendNow, startOutbox, useOnline, useWaitingEntries } from "@/lib/offline/outbox"
import type { SendOutcome } from "@/lib/offline/send"
import { cn } from "@/lib/utils"
import { WaitingList } from "./waiting-list"

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

const REFRESH_AFTER_MS = 60_000

/** Friendly result of sending what was waiting. */
export function toastSent({ sent, rejected }: SendOutcome) {
  if (sent > 0) {
    toast.success(
      sent === 1
        ? "O lançamento que aguardava internet foi enviado."
        : `${sent} lançamentos que aguardavam internet foram enviados.`,
    )
  }
  if (rejected > 0) {
    toast.error(
      `${plural(rejected, "lançamento precisa", "lançamentos precisam")} de ajuste para ser enviado.`,
      { duration: 8000 },
    )
  }
}

/**
 * Strip under the header, only when there is something to say: no internet, or entries still on
 * the device. Also keeps them being sent while the app is open.
 */
export function ConnectionStatus({ userId }: { userId: string }) {
  const router = useRouter()
  const online = useOnline()
  const entries = useWaitingEntries()
  const { open } = useQuickAdd()
  const [showList, setShowList] = useState(false)
  const refused = entries.filter((e) => e.error !== null).length

  useEffect(
    () =>
      startOutbox(userId, (outcome) => {
        if (document.visibilityState === "visible") toastSent(outcome)
        if (outcome.sent > 0) router.refresh()
      }),
    [userId, router],
  )

  // Back to the app after a while: another device may have changed something.
  useEffect(() => {
    let hiddenAt = 0
    const onChange = () => {
      if (document.visibilityState === "hidden") hiddenAt = Date.now()
      else if (hiddenAt > 0 && navigator.onLine && Date.now() - hiddenAt > REFRESH_AFTER_MS) {
        router.refresh()
      }
    }
    document.addEventListener("visibilitychange", onChange)
    return () => document.removeEventListener("visibilitychange", onChange)
  }, [router])

  // Nothing left to show: the dialog closes by itself.
  const listOpen = showList && entries.length > 0
  const visible = !online || entries.length > 0
  const Icon = refused > 0 ? CircleAlert : online ? CloudUpload : WifiOff
  const waiting = plural(entries.length, "lançamento aguardando", "lançamentos aguardando")

  return (
    <>
      <div role="status">
        {visible ? (
          <div
            className={cn(
              "flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 border-b px-4 py-2 text-sm md:px-6",
              refused > 0 ? "bg-negative/10" : "bg-muted",
            )}
          >
            <Icon aria-hidden className="size-4 shrink-0" />
            <p className="min-w-0 flex-1">
              {refused > 0
                ? `${plural(refused, "lançamento precisa", "lançamentos precisam")} de ajuste para ser enviado.`
                : online
                  ? `${waiting} envio.`
                  : entries.length > 0
                    ? `Você está sem internet. ${waiting} a conexão voltar.`
                    : "Você está sem internet. Pode lançar normalmente: enviamos quando ela voltar."}
            </p>
            {entries.length > 0 ? (
              <Button variant="outline" size="sm" onClick={() => setShowList(true)}>
                Ver
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
      <ResponsiveDialog
        open={listOpen}
        onOpenChange={setShowList}
        title="Aguardando internet"
        description="Estes lançamentos estão só neste aparelho e ainda não entram nos seus saldos. Eles são enviados sozinhos quando a conexão volta."
      >
        <WaitingList
          entries={entries}
          onFix={(entry) => {
            setShowList(false)
            open({ waiting: entry })
          }}
        />
        {online && entries.length > refused ? (
          <Button
            className="mt-3 w-full"
            onClick={async () => {
              const outcome = await sendNow()
              if (outcome?.stopped && outcome.stopped !== "busy") {
                toast.error("Ainda não deu para enviar. Tentamos de novo daqui a pouco.")
              }
            }}
          >
            Enviar agora
          </Button>
        ) : null}
      </ResponsiveDialog>
    </>
  )
}
