import "server-only"

import { desc, eq } from "drizzle-orm"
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
