"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { MailCheck } from "lucide-react"
import { useState } from "react"
import { useForm } from "react-hook-form"
import type { z } from "zod"
import { Button } from "@/components/ui/button"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { authClient } from "@/lib/auth-client"
import { authErrorMessage } from "@/lib/auth-errors"
import { forgotPasswordSchema } from "@/lib/validators/auth"
import { FormAlert } from "./form-alert"

type Values = z.input<typeof forgotPasswordSchema>

export function ForgotPasswordForm() {
  const [sent, setSent] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const form = useForm<Values>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: "" },
  })
  const { errors, isSubmitting } = form.formState

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null)
    const { email } = forgotPasswordSchema.parse(values)
    const { error } = await authClient.requestPasswordReset({
      email,
      redirectTo: "/redefinir-senha",
    })
    // Same answer whether or not the account exists (no e-mail enumeration).
    if (error && error.status === 429) {
      setFormError(authErrorMessage(error))
      return
    }
    setSent(true)
  })

  if (sent) {
    return (
      <div className="space-y-4 rounded-xl border bg-card p-5" role="status">
        <MailCheck aria-hidden className="size-8 text-primary" />
        <p className="font-medium">Confira seu e-mail</p>
        <p className="text-sm text-muted-foreground">
          Se existir uma conta com esse e-mail, enviamos um link para criar uma nova senha. Ele vale
          por 1 hora. Não achou? Olhe também a caixa de spam.
        </p>
      </div>
    )
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      {formError ? <FormAlert>{formError}</FormAlert> : null}
      <Field data-invalid={!!errors.email}>
        <FieldLabel htmlFor="email">E-mail da sua conta</FieldLabel>
        <Input
          id="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          autoFocus
          aria-invalid={!!errors.email}
          aria-describedby={errors.email ? "email-error" : undefined}
          {...form.register("email")}
        />
        <FieldError id="email-error">{errors.email?.message}</FieldError>
      </Field>
      <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
        {isSubmitting ? "Enviando..." : "Enviar link"}
      </Button>
    </form>
  )
}
