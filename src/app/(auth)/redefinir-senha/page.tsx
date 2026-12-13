import type { Metadata } from "next"
import Link from "next/link"
import { AuthHeading } from "@/components/auth/auth-heading"
import { FormAlert } from "@/components/auth/form-alert"
import { ResetPasswordForm } from "@/components/auth/reset-password-form"
import { Button } from "@/components/ui/button"

export const metadata: Metadata = { title: "Criar nova senha", referrer: "no-referrer" }

export default async function RedefinirSenhaPage({ searchParams }: PageProps<"/redefinir-senha">) {
  const params = await searchParams
  const token = typeof params.token === "string" ? params.token : null
  const invalid = !token || typeof params.error === "string"

  return (
    <>
      <AuthHeading
        title="Crie uma nova senha"
        description="Escolha uma senha que você não usa em outros sites."
      />
      {invalid ? (
        <div className="space-y-4">
          <FormAlert>
            Este link não vale mais. Os links duram 1 hora e só funcionam uma vez.
          </FormAlert>
          <Button asChild size="lg" className="w-full">
            <Link href="/esqueci-senha">Pedir um novo link</Link>
          </Button>
        </div>
      ) : (
        <ResetPasswordForm token={token} />
      )}
    </>
  )
}
