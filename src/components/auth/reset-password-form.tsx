"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import Link from "next/link"
import { useState } from "react"
import { useForm, useWatch } from "react-hook-form"
import type { z } from "zod"
import { Button } from "@/components/ui/button"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { authClient } from "@/lib/auth-client"
import { authErrorMessage } from "@/lib/auth-errors"
import { resetPasswordSchema } from "@/lib/validators/auth"
import { FormAlert } from "./form-alert"
import { PasswordInput } from "./password-input"
import { PasswordStrengthMeter } from "./password-strength-meter"

type Values = z.input<typeof resetPasswordSchema>

export function ResetPasswordForm({ token }: { token: string }) {
  const [done, setDone] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const form = useForm<Values>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: "", confirm: "" },
    mode: "onTouched",
  })
  const { errors, isSubmitting } = form.formState
  const password = useWatch({ control: form.control, name: "password" })

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null)
    const { error } = await authClient.resetPassword({ newPassword: values.password, token })
    if (error) {
      setFormError(authErrorMessage(error))
      return
    }
    setDone(true)
  })

  if (done) {
    return (
      <div className="space-y-4">
        <FormAlert tone="success">
          Pronto! Sua senha foi alterada e encerramos os acessos nos outros aparelhos.
        </FormAlert>
        <Button asChild size="lg" className="w-full">
          <Link href="/entrar">Entrar com a nova senha</Link>
        </Button>
      </div>
    )
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      {formError ? <FormAlert>{formError}</FormAlert> : null}
      <FieldGroup>
        <Field data-invalid={!!errors.password}>
          <FieldLabel htmlFor="password">Nova senha</FieldLabel>
          <PasswordInput
            id="password"
            autoComplete="new-password"
            autoFocus
            aria-invalid={!!errors.password}
            aria-describedby={errors.password ? "password-error" : undefined}
            {...form.register("password")}
          />
          <PasswordStrengthMeter password={password ?? ""} />
          <FieldError id="password-error">{errors.password?.message}</FieldError>
        </Field>
        <Field data-invalid={!!errors.confirm}>
          <FieldLabel htmlFor="confirm">Repita a nova senha</FieldLabel>
          <PasswordInput
            id="confirm"
            autoComplete="new-password"
            aria-invalid={!!errors.confirm}
            aria-describedby={errors.confirm ? "confirm-error" : undefined}
            {...form.register("confirm")}
          />
          <FieldError id="confirm-error">{errors.confirm?.message}</FieldError>
        </Field>
      </FieldGroup>
      <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
        {isSubmitting ? "Salvando..." : "Salvar nova senha"}
      </Button>
    </form>
  )
}
