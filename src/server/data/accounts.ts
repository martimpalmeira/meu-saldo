import "server-only"

import { and, asc, eq, isNull, sql } from "drizzle-orm"
import { type z } from "zod"
import { type accountSchema } from "@/lib/validators/finance"
import { db } from "@/server/db"
import { creditCard, financialAccount } from "@/server/db/schema"
import { NotFoundError } from "@/server/errors"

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
 * Deletes an account. Cards that used it as the default payment account lose that default.
 * (From Fase 3 on, accounts with transactions can only be archived.)
 */
export async function deleteAccount(userId: string, id: string) {
  await db.transaction(async (tx) => {
    await tx
      .update(creditCard)
      .set({ defaultPaymentAccountId: null })
      .where(and(eq(creditCard.userId, userId), eq(creditCard.defaultPaymentAccountId, id)))
    const deleted = await tx
      .delete(financialAccount)
      .where(and(eq(financialAccount.userId, userId), eq(financialAccount.id, id)))
      .returning({ id: financialAccount.id })
    if (deleted.length === 0) throw new NotFoundError()
  })
}

/**
 * Current balance per active account. Until transactions exist (Fase 3) it equals the
 * initial balance; the aggregation stays in SQL.
 */
export async function getTotalBalance(userId: string): Promise<bigint> {
  const [row] = await db
    .select({
      total: sql<string>`COALESCE(SUM(${financialAccount.initialBalanceCents}), 0)`,
    })
    .from(financialAccount)
    .where(
      and(
        eq(financialAccount.userId, userId),
        eq(financialAccount.includeInTotal, true),
        isNull(financialAccount.archivedAt),
      ),
    )
  return BigInt(row?.total ?? "0")
}
