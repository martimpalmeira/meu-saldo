"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { accountSchema, idSchema } from "@/lib/validators/finance"
import {
  createAccount,
  deleteAccount,
  setAccountArchived,
  updateAccount,
} from "@/server/data/accounts"
import { runAction } from "./_context"

function refresh() {
  revalidatePath("/contas")
  revalidatePath("/inicio")
}

export async function createAccountAction(input: unknown) {
  const result = await runAction(accountSchema, input, async (userId, values) => {
    const row = await createAccount(userId, values)
    return { id: row.id }
  })
  if (result.ok) refresh()
  return result
}

export async function updateAccountAction(input: unknown) {
  const result = await runAction(
    accountSchema.extend({ id: idSchema }),
    input,
    async (userId, { id, ...values }) => {
      await updateAccount(userId, id, values)
    },
  )
  if (result.ok) refresh()
  return result
}

export async function setAccountArchivedAction(input: unknown) {
  const result = await runAction(
    z.object({ id: idSchema, archived: z.boolean() }),
    input,
    (userId, { id, archived }) => setAccountArchived(userId, id, archived),
  )
  if (result.ok) refresh()
  return result
}

export async function deleteAccountAction(input: unknown) {
  const result = await runAction(z.object({ id: idSchema }), input, (userId, { id }) =>
    deleteAccount(userId, id),
  )
  if (result.ok) refresh()
  return result
}
