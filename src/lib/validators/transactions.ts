import { z } from "zod"
import { isIsoDate } from "@/lib/dates"
import { FREQUENCIES } from "@/lib/recurrence"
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
const optionalIdSchema = z
  .uuid("Escolha a conta ou o cartão.")
  .nullish()
  .transform((v) => v ?? null)

export const MAX_INSTALLMENTS = 48

const REPEAT_END_MESSAGE = "A data final da repetição precisa ser depois da data do lançamento."
function repeatEndsAfterStart(v: { date: string; repeat: { endDate: string | null } | null }) {
  return !v.repeat?.endDate || v.repeat.endDate >= v.date
}

/**
 * Scope of an edit or deletion of an installment (spec 6.3) or of a recurring occurrence
 * (spec 6.4: "só esta", "esta e as próximas", "todas as futuras").
 */
export const INSTALLMENT_SCOPES = ["single", "following", "all"] as const
export type InstallmentScope = (typeof INSTALLMENT_SCOPES)[number]

/** "Repetir" (spec 6.4): the transaction becomes the first occurrence of a recurring rule. */
export const repeatSchema = z
  .object({
    frequency: z.enum(FREQUENCIES, "Escolha de quanto em quanto tempo repete."),
    interval: z.number().int().min(1).max(12, "Escolha um intervalo de até 12."),
    endDate: isoDateSchema.nullish().transform((v) => v ?? null),
    autoMarkAsPaid: z.boolean().default(false),
  })
  .nullish()
  .transform((v) => v ?? null)

export type RepeatInput = NonNullable<z.output<typeof repeatSchema>>

export const transactionInputSchema = z.discriminatedUnion("type", [
  // An expense is paid from an account or bought on a card (then it may have installments).
  z
    .object({
      type: z.literal("expense"),
      ...common,
      categoryId: categoryIdSchema,
      accountId: optionalIdSchema,
      creditCardId: optionalIdSchema,
      installments: z
        .number()
        .int()
        .min(1, "Escolha o número de parcelas.")
        .max(MAX_INSTALLMENTS, `Parcele em no máximo ${MAX_INSTALLMENTS} vezes.`)
        .default(1),
      repeat: repeatSchema,
    })
    .refine((v) => (v.accountId === null) !== (v.creditCardId === null), {
      path: ["accountId"],
      message: "Escolha a conta ou o cartão.",
    })
    .refine((v) => v.creditCardId !== null || v.installments === 1, {
      path: ["installments"],
      message: "Parcelamento só existe em compras no cartão.",
    })
    .refine((v) => v.amountCents >= BigInt(v.installments), {
      path: ["installments"],
      message: "Cada parcela precisa ter pelo menos R$ 0,01.",
    })
    .refine((v) => v.repeat === null || v.installments === 1, {
      path: ["repeat"],
      message: "Uma compra parcelada não pode repetir. Escolha uma das duas opções.",
    })
    .refine(repeatEndsAfterStart, { path: ["repeat"], message: REPEAT_END_MESSAGE }),
  z
    .object({
      type: z.literal("income"),
      ...common,
      categoryId: categoryIdSchema,
      accountId: accountIdSchema,
      repeat: repeatSchema,
    })
    .refine(repeatEndsAfterStart, { path: ["repeat"], message: REPEAT_END_MESSAGE }),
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

/** A new transaction plus the id made on the device, which makes sending it twice harmless. */
export const newTransactionSchema = transactionInputSchema.and(
  z.object({ clientId: z.uuid().optional() }),
)

/** How many waiting entries go in one request of POST /api/lancamentos. */
export const OFFLINE_BATCH = 25

/**
 * Entries made without internet. Only the envelope is checked here: each entry is validated on
 * its own, so a bad one never holds back the others. `userId` is who made them on the device; it
 * is only compared with the session, never used to read or write data.
 */
export const offlineBatchSchema = z.object({
  userId: z.uuid(),
  entries: z
    .array(z.object({ clientId: z.uuid(), values: z.unknown() }))
    .min(1)
    .max(OFFLINE_BATCH),
})

export type TransactionInput = z.output<typeof transactionInputSchema>
export type TransactionFormInput = z.input<typeof transactionInputSchema>

export const transactionIdsSchema = z.object({
  ids: z.array(z.uuid()).min(1, "Selecione pelo menos um lançamento.").max(500),
})
