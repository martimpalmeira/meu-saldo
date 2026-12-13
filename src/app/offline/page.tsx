import { WifiOff } from "lucide-react"
import type { Metadata } from "next"
import { Logo } from "@/components/brand/logo"

export const metadata: Metadata = { title: "Sem conexão", robots: { index: false } }

/**
 * Precached by the service worker and shown for any page opened without internet.
 * Plain links only: it must work even before the app's JavaScript loads.
 */
export default function OfflinePage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-8 px-6 py-12 text-center">
      <Logo />
      <div className="max-w-sm space-y-4">
        <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-primary-soft text-primary-soft-foreground">
          <WifiOff aria-hidden className="size-7" />
        </span>
        <h1 className="text-2xl">Você está sem internet</h1>
        <p className="text-muted-foreground">
          Para manter seus dados seguros, o Meu Saldo não guarda suas finanças no aparelho. Assim
          que a conexão voltar, é só tentar de novo.
        </p>
      </div>
      <a
        href="/inicio"
        className="inline-flex h-11 items-center justify-center rounded-lg bg-primary px-6 font-medium text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        Tentar de novo
      </a>
    </main>
  )
}
