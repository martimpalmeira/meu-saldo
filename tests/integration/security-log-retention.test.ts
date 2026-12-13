import { eq, inArray, sql } from "drizzle-orm"
import { describe, expect, it } from "vitest"
import { purgeOldSecurityEvents } from "@/server/data/audit-log"
import { db } from "@/server/db"
import { auditLog } from "@/server/db/schema"
import { createVerifiedUser } from "./helpers"

describe("security log retention (Política de Privacidade: 12 months)", () => {
  it("deletes only records older than 12 months, including orphaned ones", async () => {
    const { session } = await createVerifiedUser()
    const userId = session.user.id
    const rows = await db
      .insert(auditLog)
      .values([
        { userId, event: "login", createdAt: sql`now() - interval '13 months'` },
        { userId: null, event: "account_deleted", createdAt: sql`now() - interval '13 months'` },
        { userId, event: "login", createdAt: sql`now() - interval '11 months'` },
        { userId, event: "login" },
      ])
      .returning({ id: auditLog.id })
    const ids = rows.map((r) => r.id)

    expect(await purgeOldSecurityEvents()).toBeGreaterThanOrEqual(2)
    const left = await db
      .select({ id: auditLog.id })
      .from(auditLog)
      .where(inArray(auditLog.id, ids))
    expect(left.map((r) => r.id).sort()).toEqual([ids[2], ids[3]].sort())

    // Idempotent: a second run (cron retried) removes nothing of this user.
    await purgeOldSecurityEvents()
    const again = await db
      .select({ id: auditLog.id })
      .from(auditLog)
      .where(eq(auditLog.userId, userId))
    expect(again.length).toBeGreaterThanOrEqual(2)
  })
})
