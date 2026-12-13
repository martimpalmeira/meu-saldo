import { z } from "zod"

export const PASSWORD_MIN = 8
export const PASSWORD_MAX = 128

/** Shared (client + server) validation schemas for authentication forms. Messages in pt-BR. */

export const emailSchema = z
  .string()
  .trim()
  .min(1, "Informe seu e-mail.")
  .max(254, "E-mail muito longo.")
  .pipe(z.email("Esse e-mail não parece válido. Confira se digitou certinho."))
  .transform((v) => v.toLowerCase())

export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN, `A senha precisa ter pelo menos ${PASSWORD_MIN} caracteres.`)
  .max(PASSWORD_MAX, `A senha pode ter no máximo ${PASSWORD_MAX} caracteres.`)

export const nameSchema = z
  .string()
  .trim()
  .min(2, "Conte pra gente como podemos te chamar.")
  .max(80, "Nome muito longo.")

export const signUpSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  password: passwordSchema,
})

export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Informe sua senha.").max(PASSWORD_MAX),
})

export const forgotPasswordSchema = z.object({ email: emailSchema })

export const resetPasswordSchema = z
  .object({ password: passwordSchema, confirm: z.string() })
  .refine((v) => v.password === v.confirm, {
    path: ["confirm"],
    message: "As senhas não são iguais.",
  })

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Informe sua senha atual.").max(PASSWORD_MAX),
    newPassword: passwordSchema,
    confirm: z.string(),
  })
  .refine((v) => v.newPassword === v.confirm, {
    path: ["confirm"],
    message: "As senhas não são iguais.",
  })
  .refine((v) => v.newPassword !== v.currentPassword, {
    path: ["newPassword"],
    message: "A nova senha precisa ser diferente da atual.",
  })

export const setPasswordSchema = z
  .object({ newPassword: passwordSchema, confirm: z.string() })
  .refine((v) => v.newPassword === v.confirm, {
    path: ["confirm"],
    message: "As senhas não são iguais.",
  })

export const totpCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, "O código tem 6 números.")

export const backupCodeSchema = z
  .string()
  .trim()
  .min(6, "Confira o código de backup.")
  .max(32, "Confira o código de backup.")

export const confirmPasswordSchema = z.object({
  password: z.string().min(1, "Informe sua senha.").max(PASSWORD_MAX),
})
