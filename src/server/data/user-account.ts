import "server-only"

import { eq } from "drizzle-orm"
import { db } from "@/server/db"
import { user } from "@/server/db/schema"

/**
 * Deletes the user and, through ON DELETE CASCADE, every row that belongs to them (accounts,
 * cards, transactions, budgets, goals, notifications, sessions, sign-in methods, 2FA).
 * The security history keeps the "account_deleted" record with `userId` set to NULL.
 */
export async function deleteUserAccount(userId: string) {
  await db.delete(user).where(eq(user.id, userId))
}
