import { HeartHandshake } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { AuthHeading } from "@/components/auth/auth-heading"
import { ForgetDeviceData } from "@/components/offline/forget-device-data"
import { Button } from "@/components/ui/button"

export const metadata: Metadata = { title: "Conta excluída" }

/** Where the account deletion lands (the session is already gone). */
export default function ContaExcluidaPage() {
  return (
    <>
      <ForgetDeviceData />
      <span className="mb-5 flex size-14 items-center justify-center rounded-2xl bg-primary-soft text-primary-soft-foreground">
        <HeartHandshake aria-hidden className="size-7" />
      </span>
      <AuthHeading
        title="Sua conta foi excluída"
        description="Apagamos sua conta e todos os seus dados. Obrigado por ter usado o Meu Saldo. Se quiser voltar um dia, é só criar uma conta nova."
      />
      <Button asChild size="lg" className="w-full">
        <Link href="/">Ir para a página inicial</Link>
      </Button>
    </>
  )
}
