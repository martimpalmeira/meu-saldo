"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp"
import { authClient } from "@/lib/auth-client"
import { authErrorMessage } from "@/lib/auth-errors"
import { backupCodeSchema, totpCodeSchema } from "@/lib/validators/auth"
import { FormAlert } from "./form-alert"

/** Second step of sign-in: 6-digit authenticator code or a backup code. */
export function TwoFactorForm({ next }: { next: string }) {
  const router = useRouter()
  const [mode, setMode] = useState<"totp" | "backup">("totp")
  const [code, setCode] = useState("")
  const [trustDevice, setTrustDevice] = useState(false)
  const [pending, setPending] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [expired, setExpired] = useState(false)

  async function submit(value: string) {
    const parsed = (mode === "totp" ? totpCodeSchema : backupCodeSchema).safeParse(value)
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? "Confira o código.")
      return
    }
    setPending(true)
    setFormError(null)
    const { error } =
      mode === "totp"
        ? await authClient.twoFactor.verifyTotp({ code: parsed.data, trustDevice })
        : await authClient.twoFactor.verifyBackupCode({ code: parsed.data, trustDevice })
    if (error) {
      setPending(false)
      setCode("")
      setFormError(authErrorMessage(error, "Código incorreto. Tente de novo."))
      if (
        error.code === "INVALID_TWO_FACTOR_COOKIE" ||
        error.code === "TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE"
      ) {
        setExpired(true)
      }
      return
    }
    router.replace(next as Parameters<typeof router.replace>[0])
    router.refresh()
  }

  if (expired) {
    return (
      <div className="space-y-4">
        {formError ? <FormAlert>{formError}</FormAlert> : null}
        <Button asChild size="lg" className="w-full">
          <Link href="/entrar">Entrar de novo</Link>
        </Button>
      </div>
    )
  }

  return (
    <form
      noValidate
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault()
        void submit(code)
      }}
    >
      {formError ? <FormAlert>{formError}</FormAlert> : null}
      {mode === "totp" ? (
        <Field>
          <FieldLabel htmlFor="totp">Código do aplicativo autenticador</FieldLabel>
          <InputOTP
            id="totp"
            maxLength={6}
            value={code}
            onChange={(v) => {
              setCode(v)
              if (v.length === 6 && !pending) void submit(v)
            }}
            inputMode="numeric"
            pattern="^[0-9]*$"
            autoComplete="one-time-code"
            autoFocus
            aria-label="Código de 6 números"
            containerClassName="justify-center"
          >
            <InputOTPGroup>
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <InputOTPSlot key={i} index={i} className="size-12 text-lg" />
              ))}
            </InputOTPGroup>
          </InputOTP>
          <FieldDescription>
            Abra o app (Google Authenticator, Authy...) e digite o código de 6 números.
          </FieldDescription>
        </Field>
      ) : (
        <Field>
          <FieldLabel htmlFor="backup">Código de backup</FieldLabel>
          <Input
            id="backup"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            autoFocus
            className="font-mono tracking-wider"
          />
          <FieldDescription>Cada código de backup funciona uma única vez.</FieldDescription>
        </Field>
      )}

      <div className="flex items-center gap-2.5">
        <Checkbox
          id="trust"
          checked={trustDevice}
          onCheckedChange={(v) => setTrustDevice(v === true)}
        />
        <FieldLabel htmlFor="trust" className="font-normal">
          Confiar neste aparelho por 30 dias
        </FieldLabel>
      </div>

      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending ? "Verificando..." : "Verificar"}
      </Button>
      <Button
        type="button"
        variant="link"
        className="w-full"
        onClick={() => {
          setMode((m) => (m === "totp" ? "backup" : "totp"))
          setCode("")
          setFormError(null)
        }}
      >
        {mode === "totp" ? "Usar um código de backup" : "Usar o aplicativo autenticador"}
      </Button>
    </form>
  )
}
