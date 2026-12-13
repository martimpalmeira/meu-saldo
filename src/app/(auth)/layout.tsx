import { ShieldCheck, Sparkles, Zap } from "lucide-react"
import Link from "next/link"
import { AuthIllustration } from "@/components/auth/auth-illustration"
import { Logo } from "@/components/brand/logo"

const POINTS = [
  { icon: Zap, text: "Anote um gasto em segundos, de onde estiver." },
  { icon: Sparkles, text: "Veja para onde vai seu dinheiro, sem planilhas." },
  { icon: ShieldCheck, text: "Seus dados protegidos com verificação em duas etapas." },
] as const

/** Split layout: brand panel with illustration on desktop, focused form on mobile. */
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <aside className="relative hidden overflow-hidden bg-[#0E6B4D] text-white lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div
          aria-hidden
          className="absolute inset-0 bg-[radial-gradient(circle_at_20%_10%,rgba(52,195,143,0.35),transparent_45%),radial-gradient(circle_at_90%_90%,rgba(242,169,59,0.25),transparent_40%)]"
        />
        <Link href="/" className="relative inline-flex w-fit items-center gap-2.5 rounded-lg">
          <span className="rounded-[14px] bg-white/10 p-1">
            <Logo hideWordmark markClassName="size-9" />
          </span>
          <span className="text-xl font-bold tracking-tight">Meu Saldo</span>
        </Link>
        <AuthIllustration className="relative mx-auto w-full max-w-md drop-shadow-2xl" />
        <div className="relative space-y-5">
          <p className="max-w-md text-2xl leading-snug font-semibold">
            Suas finanças organizadas, sem complicação.
          </p>
          <ul className="space-y-3">
            {POINTS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-white/90">
                <span className="flex size-8 items-center justify-center rounded-lg bg-white/12">
                  <Icon aria-hidden className="size-4" />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>
      </aside>
      <main id="conteudo" className="flex flex-col px-5 py-8 sm:px-10">
        <Link href="/" className="mb-8 w-fit lg:hidden" aria-label="Meu Saldo, página inicial">
          <Logo />
        </Link>
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center">
          {children}
        </div>
      </main>
    </div>
  )
}
