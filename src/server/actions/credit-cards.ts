"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { creditCardSchema, idSchema, payInvoiceSchema } from "@/lib/validators/finance"
import {
  createCreditCard,
  deleteCreditCard,
  payInvoice,
  setCreditCardArchived,
  updateCreditCard,
} from "@/server/data/credit-cards"
import { runAction } from "./_context"

/** Invoices, limits and balances change in several screens. */
function refresh() {
  revalidatePath("/", "layout")
}

export async function createCreditCardAction(input: unknown) {
  const result = await runAction(creditCardSchema, input, async (userId, values) => {
    const row = await createCreditCard(userId, values)
    return { id: row.id }
  })
  if (result.ok) refresh()
  return result
}

export async function updateCreditCardAction(input: unknown) {
  const result = await runAction(
    creditCardSchema.extend({ id: idSchema }),
    input,
    async (userId, { id, ...values }) => {
      await updateCreditCard(userId, id, values)
    },
  )
  if (result.ok) refresh()
  return result
}

export async function setCreditCardArchivedAction(input: unknown) {
  const result = await runAction(
    z.object({ id: idSchema, archived: z.boolean() }),
    input,
    (userId, { id, archived }) => setCreditCardArchived(userId, id, archived),
  )
  if (result.ok) refresh()
  return result
}

export async function deleteCreditCardAction(input: unknown) {
  const result = await runAction(z.object({ id: idSchema }), input, (userId, { id }) =>
    deleteCreditCard(userId, id),
  )
  if (result.ok) refresh()
  return result
}

/** Pays an invoice (full or partial). Returns the ids of the payment, for "Desfazer". */
export async function payInvoiceAction(input: unknown) {
  const result = await runAction(payInvoiceSchema, input, async (userId, values) => ({
    ids: await payInvoice(userId, values),
  }))
  if (result.ok) refresh()
  return result
}
