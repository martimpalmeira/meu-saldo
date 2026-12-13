"use client"

import { Download, EllipsisVertical, MonitorDown, Share, SquarePlus } from "lucide-react"
import { useEffect, useState, useSyncExternalStore } from "react"
import { Button } from "@/components/ui/button"

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: string }>
}
type Platform = "ios" | "android" | "desktop"

function detectPlatform(): Platform {
  const ua = navigator.userAgent
  if (/iPhone|iPad|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1))
    return "ios"
  if (/Android/.test(ua)) return "android"
  return "desktop"
}

const subscribeNoop = () => () => {}

/** PWA install help (spec 7.2 step 6): native prompt when the browser offers it, steps otherwise. */
export function InstallInstructions() {
  const platform = useSyncExternalStore<Platform | null>(subscribeNoop, detectPlatform, () => null)
  const [promptEvent, setPromptEvent] = useState<InstallPromptEvent | null>(null)
  const [installed, setInstalled] = useState(false)

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault()
      setPromptEvent(e as InstallPromptEvent)
    }
    const onInstalled = () => setInstalled(true)
    window.addEventListener("beforeinstallprompt", onPrompt)
    window.addEventListener("appinstalled", onInstalled)
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt)
      window.removeEventListener("appinstalled", onInstalled)
    }
  }, [])

  if (installed) {
    return (
      <p className="rounded-xl border bg-card p-4 font-medium">
        Pronto! O Meu Saldo já está instalado.
      </p>
    )
  }

  return (
    <div className="space-y-4">
      {promptEvent ? (
        <Button
          size="lg"
          variant="outline"
          className="w-full"
          onClick={async () => {
            await promptEvent.prompt()
            const choice = await promptEvent.userChoice
            if (choice.outcome === "accepted") setInstalled(true)
            setPromptEvent(null)
          }}
        >
          <Download aria-hidden data-icon="inline-start" />
          Instalar agora
        </Button>
      ) : null}

      <div className="rounded-xl border bg-card p-4">
        {platform === "ios" ? (
          <ol className="list-decimal space-y-2 pl-5">
            <li>
              Abra o Meu Saldo no <strong>Safari</strong>.
            </li>
            <li>
              Toque em{" "}
              <Share aria-label="Compartilhar" className="inline size-4 align-text-bottom" />{" "}
              <strong>Compartilhar</strong>, na barra de baixo.
            </li>
            <li>
              Escolha <SquarePlus aria-hidden className="inline size-4 align-text-bottom" />{" "}
              <strong>Adicionar à Tela de Início</strong> e confirme.
            </li>
          </ol>
        ) : platform === "android" ? (
          <ol className="list-decimal space-y-2 pl-5">
            <li>
              Abra o Meu Saldo no <strong>Chrome</strong>.
            </li>
            <li>
              Toque no menu{" "}
              <EllipsisVertical
                aria-label="três pontinhos"
                className="inline size-4 align-text-bottom"
              />{" "}
              no canto de cima.
            </li>
            <li>
              Escolha <strong>Instalar app</strong> (ou <strong>Adicionar à tela inicial</strong>).
            </li>
          </ol>
        ) : (
          <ol className="list-decimal space-y-2 pl-5">
            <li>
              No <strong>Chrome</strong> ou no <strong>Edge</strong>, procure o ícone{" "}
              <MonitorDown aria-hidden className="inline size-4 align-text-bottom" /> de instalar no
              fim da barra de endereço.
            </li>
            <li>
              Clique em <strong>Instalar</strong>. O app abre em uma janela própria.
            </li>
            <li>No celular, abra este mesmo endereço e siga as instruções que aparecerem.</li>
          </ol>
        )}
      </div>
    </div>
  )
}
