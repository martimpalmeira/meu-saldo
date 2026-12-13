import "server-only"

import { and, eq, sql } from "drizzle-orm"
import { db } from "@/server/db"
import { auditLog, type AuditEvent } from "@/server/db/schema"
import { getRequestInfo } from "@/server/security/request-info"

/**
 * Records a security event. Never pass financial data, passwords, codes or tokens here.
 * Failures are logged (without payload) and swallowed: auditing must not break sign-in.
 */
export async function recordAuditEvent(input: {
  userId: string | null
  event: AuditEvent
  headers?: Headers | null
}) {
  const info = getRequestInfo(input.headers)
  try {
    await db.insert(auditLog).values({
      userId: input.userId,
      event: input.event,
      ip: info.ip,
      userAgent: info.userAgent,
      device: info.device,
      location: info.location,
    })
  } catch (error) {
    console.error(
      `[audit] failed to record "${input.event}":`,
      error instanceof Error ? error.name : "unknown",
    )
  }
  return info
}

/**
 * True when the user has signed in before, but never from this device (browser + OS).
 * Call it BEFORE recording the current login.
 */
export async function isUnknownDevice(userId: string, device: string | null) {
  if (!device) return false
  const [row] = await db
    .select({
      total: sql<number>`count(*)::int`,
      sameDevice: sql<number>`count(*) filter (where ${auditLog.device} = ${device})::int`,
    })
    .from(auditLog)
    .where(and(eq(auditLog.userId, userId), eq(auditLog.event, "login")))
  return !!row && row.total > 0 && row.sameDevice === 0
}
