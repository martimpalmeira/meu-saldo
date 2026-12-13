import { z } from "zod"
import { isIsoMonth } from "@/lib/dates"
import { colorSchema, iconSchema, idSchema, nameSchema, nonNegativeCentsSchema } from "./finance"
import { isoDateSchema, positiveCentsSchema } from "./transactions"

/** Budgets and goals (spec 6.5 / 6.6). Shared by forms and Server Actions; messages in pt-BR. */

export const monthSchema = z.string().refine(isIsoMonth, "Escolha um mês válido.")

/** Setting a budget to zero removes it. */
export const budgetSchema = z.object({
  categoryId: z.uuid("Escolha uma categoria."),
  month: monthSchema,
  amountCents: nonNegativeCentsSchema,
})

export const budgetMonthSchema = z.object({ month: monthSchema })

const optionalDate = isoDateSchema.nullish().transform((v) => v ?? null)

export const goalSchema = z.object({
  name: nameSchema(60),
  targetCents: positiveCentsSchema,
  targetDate: optionalDate,
  icon: iconSchema,
  color: colorSchema,
  linkedAccountId: z
    .uuid("Escolha a conta.")
    .nullish()
    .transform((v) => v ?? null),
})

export type GoalInput = z.output<typeof goalSchema>

export const goalUpdateSchema = goalSchema.extend({ id: idSchema })

export const goalArchiveSchema = z.object({ id: idSchema, archived: z.boolean() })

export const contributionSchema = z.object({
  goalId: idSchema,
  kind: z.enum(["deposit", "withdraw"]),
  amountCents: positiveCentsSchema,
  date: isoDateSchema,
  note: z
    .string()
    .trim()
    .max(120, "Use no máximo 120 caracteres.")
    .nullish()
    .transform((v) => (v ? v : null)),
})

export type ContributionInput = z.output<typeof contributionSchema>
