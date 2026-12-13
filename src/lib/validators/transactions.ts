import { z } from "zod"
import { isIsoDate } from "@/lib/dates"
import { centsSchema } from "./finance"

/** Shared by the quick-add form (client) and the Server Actions (server). Messages in pt-BR. */

export const TRANSACTION_STATUS_VALUES = ["paid", "pending"] as const

export const isoDateSchema = z
  .string({ error: "Escolha a data." })
  .refine(isIsoDate, "Escolha uma data válida.")

export const positiveCentsSchema = centsSchema.refine(
  (v) => v > 0n,
  "Informe um valor maior que zero.",
)

export const descriptionSchema = z
  .string()
  .trim()
  .max(120, "Use no máximo 120 caracteres.")
  .default("")

export const notesSchema = z
  .string()
  .trim()
  .max(500, "Use no máximo 500 caracteres.")
  .nullish()
  .transform((v) => (v ? v : null))

/** Up to 10 tags; "#" is dropped and duplicates (ignoring case) are removed. */
export const tagsSchema = z
  .array(
    z
      .string()
      .trim()
      .transform((t) => t.replace(/^#+/, "").trim())
      .pipe(z.string().min(1, "Etiqueta vazia.").max(30, "Etiqueta longa demais.")),
  )
  .max(10, "Use no máximo 10 etiquetas.")
  .default([])
  .transform((tags) => {
    const seen = new Set<string>()
    return tags.filter((t) => {
      const key = t.toLocaleLowerCase("pt-BR")
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
  })

const common = {
  amountCents: positiveCentsSchema,
  date: isoDateSchema,
  description: descriptionSchema,
  notes: notesSchema,
  tags: tagsSchema,
  status: z.enum(TRANSACTION_STATUS_VALUES),
}

const categoryIdSchema = z.uuid("Escolha uma categoria.")
const accountIdSchema = z.uuid("Escolha a conta.")

export const transactionInputSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("expense"),
    ...common,
    categoryId: categoryIdSchema,
    accountId: accountIdSchema,
  }),
  z.object({
    type: z.literal("income"),
    ...common,
    categoryId: categoryIdSchema,
    accountId: accountIdSchema,
  }),
  z
    .object({
      type: z.literal("transfer"),
      ...common,
      fromAccountId: z.uuid("Escolha a conta de origem."),
      toAccountId: z.uuid("Escolha a conta de destino."),
    })
    .refine((v) => v.fromAccountId !== v.toAccountId, {
      path: ["toAccountId"],
      message: "Escolha uma conta diferente da de origem.",
    }),
])

export type TransactionInput = z.output<typeof transactionInputSchema>
export type TransactionFormInput = z.input<typeof transactionInputSchema>

export const transactionIdsSchema = z.object({
  ids: z.array(z.uuid()).min(1, "Selecione pelo menos um lançamento.").max(500),
})
