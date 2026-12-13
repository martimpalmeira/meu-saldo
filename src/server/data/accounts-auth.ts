import "server-only"

import { eq } from "drizzle-orm"
import { db } from "@/server/db"
import { account } from "@/server/db/schema"

/** Sign-in methods linked to ONE user: whether a password exists and which providers are linked. */
export async function getSignInMethods(userId: string) {
  const rows = await db
    .select({ providerId: account.providerId })
    .from(account)
    .where(eq(account.userId, userId))
  const providers = rows.map((r) => r.providerId)
  return {
    hasPassword: providers.includes("credential"),
    google: providers.includes("google"),
  }
}
