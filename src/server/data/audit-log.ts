import "server-only"

import { desc, eq, lt, sql } from "drizzle-orm"
import { db } from "@/server/db"
import { auditLog } from "@/server/db/schema"

/** Latest security events of ONE user (Configurações > Segurança). */
export async function listSecurityEvents(userId: string, limit = 20) {
  return db
    .select({
      id: auditLog.id,
      event: auditLog.event,
      device: auditLog.device,
      location: auditLog.location,
      ip: auditLog.ip,
      createdAt: auditLog.createdAt,
    })
    .from(auditLog)
    .where(eq(auditLog.userId, userId))
    .orderBy(desc(auditLog.createdAt))
    .limit(Math.min(Math.max(limit, 1), 100))
}

/**
 * Privacy Policy: security records (IP, device) are kept for 12 months, longer than the 6 months
 * the Marco Civil da Internet (art. 15) requires, then deleted. Runs in the daily cron.
 */
export const SECURITY_LOG_RETENTION = sql`interval '12 months'`

export async function purgeOldSecurityEvents() {
  const rows = await db
    .delete(auditLog)
    .where(lt(auditLog.createdAt, sql`now() - ${SECURITY_LOG_RETENTION}`))
    .returning({ id: auditLog.id })
  return rows.length
}
