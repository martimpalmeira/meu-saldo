import "server-only"

import { and, asc, eq, isNull, sql } from "drizzle-orm"
import type { z } from "zod"
import type { creditCardSchema } from "@/lib/validators/finance"
import { db } from "@/server/db"
import { creditCard } from "@/server/db/schema"
import { NotFoundError } from "@/server/errors"
import { getAccount } from "./accounts"

export type CreditCardValues = z.output<typeof creditCardSchema>

export async function listCreditCards(userId: string) {
  return db
    .select()
    .from(creditCard)
    .where(and(eq(creditCard.userId, userId), isNull(creditCard.archivedAt)))
    .orderBy(asc(creditCard.sortOrder), asc(creditCard.createdAt))
}

/** Creates a card. The default payment account must belong to the same user. */
export async function createCreditCard(userId: string, values: CreditCardValues) {
  if (values.defaultPaymentAccountId) {
    const account = await getAccount(userId, values.defaultPaymentAccountId)
    if (!account || account.archivedAt) {
      throw new NotFoundError("Escolha uma conta válida para pagar a fatura.")
    }
  }
  const [row] = await db
    .insert(creditCard)
    .values({
      ...values,
      userId,
      sortOrder: sql`(SELECT COALESCE(MAX(${creditCard.sortOrder}) + 1, 0) FROM ${creditCard} WHERE ${creditCard.userId} = ${userId})`,
    })
    .returning()
  return row!
}
