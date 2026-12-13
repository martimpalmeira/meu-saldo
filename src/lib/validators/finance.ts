import { isIsoDate, isIsoMonth } from "@/lib/dates"
import { z } from "zod"
import { COLOR_KEYS } from "@/lib/catalog/colors"
import { ICON_KEYS } from "@/lib/catalog/icons"
import { MAX_CENTS } from "@/lib/money"
import { nameSchema as personNameSchema } from "./auth"

/** Same schemas on the client (forms) and on the server (actions). Messages in pt-BR. */

export const ACCOUNT_TYPE_VALUES = ["checking", "savings", "cash", "investment", "other"] as const
export const CATEGORY_KIND_VALUES = ["expense", "income"] as const
export const BUDGET_GROUP_VALUES = ["essentials", "lifestyle", "savings"] as const

export const idSchema = z.uuid("Item inválido.")

export const nameSchema = (max = 40) =>
  z
    .string()
    .trim()
    .min(1, "Dê um nome.")
    .max(max, `Use no máximo ${max} caracteres.`)
    .refine((v) => !/[<>]/.test(v), "Evite os caracteres < e >.")

/** Integer cents as bigint (forms send bigint; strings of digits are accepted too). */
export const centsSchema = z
  .union([z.bigint(), z.string().regex(/^-?\d{1,16}$/), z.number().int()])
  .transform((v) => BigInt(v))
  .refine((v) => v <= MAX_CENTS && v >= -MAX_CENTS, "Valor alto demais.")

export const nonNegativeCentsSchema = centsSchema.refine(
  (v) => v >= 0n,
  "O valor não pode ser negativo.",
)

export const colorSchema = z
  .number({ error: "Escolha uma cor." })
  .int()
  .min(1, "Escolha uma cor.")
  .max(COLOR_KEYS.length, "Escolha uma cor.")

export const iconSchema = z.enum(ICON_KEYS, { error: "Escolha um ícone." })

export const accountSchema = z.object({
  name: nameSchema(),
  type: z.enum(ACCOUNT_TYPE_VALUES, { error: "Escolha o tipo de conta." }),
  initialBalanceCents: centsSchema,
  color: colorSchema,
  icon: iconSchema,
  includeInTotal: z.boolean(),
})
export type AccountInput = z.input<typeof accountSchema>

export const categorySchema = z
  .object({
    name: nameSchema(),
    kind: z.enum(CATEGORY_KIND_VALUES),
    icon: iconSchema,
    color: colorSchema,
    parentId: idSchema.nullable(),
    budgetGroup: z.enum(BUDGET_GROUP_VALUES).nullable(),
  })
  .refine((v) => v.kind === "expense" || v.budgetGroup === null, {
    path: ["budgetGroup"],
    message: "Só despesas têm grupo de orçamento.",
  })
export type CategoryInput = z.input<typeof categorySchema>

export const dayOfMonthSchema = z.coerce
  .number({ error: "Escolha o dia." })
  .int()
  .min(1, "Use um dia entre 1 e 31.")
  .max(31, "Use um dia entre 1 e 31.")

export const creditCardSchema = z.object({
  name: nameSchema(),
  limitCents: nonNegativeCentsSchema,
  closingDay: dayOfMonthSchema,
  dueDay: dayOfMonthSchema,
  defaultPaymentAccountId: idSchema.nullable(),
  color: colorSchema,
  icon: iconSchema,
})
export type CreditCardInput = z.input<typeof creditCardSchema>

/** Invoice payment (spec 6.3): full or partial, from one of the user's accounts. */
export const payInvoiceSchema = z.object({
  cardId: idSchema,
  referenceMonth: z.string().refine(isIsoMonth, "Fatura inválida."),
  accountId: z.uuid("Escolha a conta que vai pagar."),
  amountCents: centsSchema.refine((v) => v > 0n, "Informe um valor maior que zero."),
  date: z.string({ error: "Escolha a data." }).refine(isIsoDate, "Escolha uma data válida."),
})

export const reorderSchema = z.object({
  ids: z.array(idSchema).min(1).max(300),
})

export const mergeCategoriesSchema = z
  .object({ sourceId: idSchema, targetId: idSchema })
  .refine((v) => v.sourceId !== v.targetId, {
    path: ["targetId"],
    message: "Escolha outra categoria.",
  })

/** IANA time zones known to this runtime (validated on the server). */
export function isValidTimeZone(tz: string) {
  try {
    new Intl.DateTimeFormat("pt-BR", { timeZone: tz })
    return true
  } catch {
    return false
  }
}

export const preferencesSchema = z.object({
  timezone: z.string().max(64).refine(isValidTimeZone, "Fuso horário inválido."),
  weekStartsOn: z.union([z.literal(0), z.literal(1)]),
  theme: z.enum(["light", "dark", "system"]),
})
export type PreferencesInput = z.input<typeof preferencesSchema>

export const profileSchema = z.object({ name: personNameSchema })

export const incomeSchema = z.object({
  monthlyIncomeCents: nonNegativeCentsSchema.nullable(),
})
