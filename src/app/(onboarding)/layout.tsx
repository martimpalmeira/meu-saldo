import Link from "next/link"
import { Logo } from "@/components/brand/logo"

export default function OnboardingLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="min-h-dvh bg-background">
      <header className="mx-auto flex w-full max-w-xl items-center px-5 pt-6">
        <Link href="/" aria-label="Meu Saldo" className="w-fit">
          <Logo />
        </Link>
      </header>
      <main id="conteudo" className="px-5 pt-8 pb-16">
        {children}
      </main>
    </div>
  )
}
