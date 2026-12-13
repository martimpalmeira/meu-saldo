import "server-only"

import { and, asc, eq, inArray, isNotNull, isNull, or, sql } from "drizzle-orm"
import { type z } from "zod"
import { type accountSchema } from "@/lib/validators/finance"
import { db } from "@/server/db"
import { creditCard, financialAccount, transaction, goal } from "@/server/db/schema"
import { NotFoundError, UserFacingError } from "@/server/errors"
import { rulesUsing } from "./recurrences"
import { getBalanceTotals } from "./transactions"

/*
 * Every function takes the userId from the authenticated session and filters by it.
 * A row of another user is reported exactly like a missing row (NotFoundError).
 */

export type AccountValues = z.output<typeof accountSchema>
export type AccountRow = typeof financialAccount.$inferSelect

export async function listAccounts(userId: string, opts: { includeArchived?: boolean } = {}) {
  return db
    .select()
    .from(financialAccount)
    .where(
      and(
        eq(financialAccount.userId, userId),
        opts.includeArchived ? undefined : isNull(financialAccount.archivedAt),
      ),
    )
    .orderBy(asc(financialAccount.sortOrder), asc(financialAccount.createdAt))
}

export async function getAccount(userId: string, id: string) {
  const [row] = await db
    .select()
    .from(financialAccount)
    .where(and(eq(financialAccount.userId, userId), eq(financialAccount.id, id)))
  return row ?? null
}

export async function createAccount(userId: string, values: AccountValues) {
  const [row] = await db
    .insert(financialAccount)
    .values({
      ...values,
      userId,
      sortOrder: sql`(SELECT COALESCE(MAX(${financialAccount.sortOrder}) + 1, 0) FROM ${financialAccount} WHERE ${financialAccount.userId} = ${userId})`,
    })
    .returning()
  return row!
}

export async function updateAccount(userId: string, id: string, values: AccountValues) {
  const [row] = await db
    .update(financialAccount)
    .set(values)
    .where(and(eq(financialAccount.userId, userId), eq(financialAccount.id, id)))
    .returning()
  if (!row) throw new NotFoundError()
  return row
}

export async function setAccountArchived(userId: string, id: string, archived: boolean) {
  const [row] = await db
    .update(financialAccount)
    .set({ archivedAt: archived ? new Date() : null })
    .where(and(eq(financialAccount.userId, userId), eq(financialAccount.id, id)))
    .returning({ id: financialAccount.id })
  if (!row) throw new NotFoundError()
}

/**
 * Deletes an account that has no transactions (spec 7.5: otherwise archive it, which keeps the
 * history). Deleted-but-restorable transactions of the account are purged with it, and cards
 * that used it as the default payment account (and goals linked to it) lose that link.
 */
export async function deleteAccount(userId: string, id: string) {
  await db.transaction(async (tx) => {
    const [used] = await tx
      .select({ id: transaction.id })
      .from(transaction)
      .where(
        and(
          eq(transaction.userId, userId),
          eq(transaction.accountId, id),
          isNull(transaction.deletedAt),
        ),
      )
      .limit(1)
    if (used) {
      throw new UserFacingError(
        "Essa conta tem lançamentos. Para tirá-la da lista sem perder o histórico, use Arquivar.",
      )
    }
    if (await rulesUsing(tx, userId, { accountId: id })) {
      throw new UserFacingError(
        "Essa conta é usada numa recorrência. Troque ou exclua a recorrência na tela Recorrentes antes.",
      )
    }
    const groups = tx
      .select({ id: transaction.transferGroupId })
      .from(transaction)
      .where(
        and(
          eq(transaction.userId, userId),
          eq(transaction.accountId, id),
          isNotNull(transaction.transferGroupId),
        ),
      )
    await tx
      .delete(transaction)
      .where(
        and(
          eq(transaction.userId, userId),
          isNotNull(transaction.deletedAt),
          or(eq(transaction.accountId, id), inArray(transaction.transferGroupId, groups)),
        ),
      )
    await tx
      .update(creditCard)
      .set({ defaultPaymentAccountId: null })
      .where(and(eq(creditCard.userId, userId), eq(creditCard.defaultPaymentAccountId, id)))
    await tx
      .update(goal)
      .set({ linkedAccountId: null })
      .where(and(eq(goal.userId, userId), eq(goal.linkedAccountId, id)))
    const deleted = await tx
      .delete(financialAccount)
      .where(and(eq(financialAccount.userId, userId), eq(financialAccount.id, id)))
      .returning({ id: financialAccount.id })
    if (deleted.length === 0) throw new NotFoundError()
  })
}

/** Current total of the active accounts marked "somar no saldo total" (spec 6.2). */
export async function getTotalBalance(userId: string): Promise<bigint> {
  const { current } = await getBalanceTotals(userId, "2199-12-31")
  return current
}
