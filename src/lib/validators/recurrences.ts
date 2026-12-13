import { z } from "zod"
import { FREQUENCIES } from "@/lib/recurrence"
import { descriptionSchema, isoDateSchema, positiveCentsSchema } from "./transactions"

/** Editing a recurring rule on the "Recorrentes" screen (spec 7.9). Messages in pt-BR. */

const optionalIdSchema = z
  .uuid("Escolha a conta ou o cartão.")
  .nullish()
  .transform((v) => v ?? null)

export const recurringRuleSchema = z
  .object({
    id: z.uuid(),
    amountCents: positiveCentsSchema,
    description: descriptionSchema,
    categoryId: z.uuid("Escolha uma categoria."),
    accountId: optionalIdSchema,
    creditCardId: optionalIdSchema,
    frequency: z.enum(FREQUENCIES, "Escolha de quanto em quanto tempo repete."),
    interval: z.number().int().min(1).max(12, "Escolha um intervalo de até 12."),
    /** Date of the next occurrence; changing it (or the frequency) moves the whole schedule. */
    nextDate: isoDateSchema,
    endDate: isoDateSchema.nullish().transform((v) => v ?? null),
    autoMarkAsPaid: z.boolean().default(false),
  })
  .refine((v) => (v.accountId === null) !== (v.creditCardId === null), {
    path: ["accountId"],
    message: "Escolha a conta ou o cartão.",
  })
  .refine((v) => !v.endDate || v.endDate >= v.nextDate, {
    path: ["endDate"],
    message: "A data final precisa ser depois da próxima data.",
  })

export type RecurringRuleInput = z.output<typeof recurringRuleSchema>

export const ruleIdSchema = z.object({ id: z.uuid() })
export const rulePauseSchema = z.object({ id: z.uuid(), paused: z.boolean() })
