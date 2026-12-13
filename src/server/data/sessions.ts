import "server-only"

import { and, desc, eq, gt } from "drizzle-orm"
import { db } from "@/server/db"
import { session } from "@/server/db/schema"

/** Active sessions of ONE user. `userId` must come from the authenticated session. */
export async function listActiveSessions(userId: string) {
  return db
    .select({
      id: session.id,
      userAgent: session.userAgent,
      ipAddress: session.ipAddress,
      location: session.location,
      createdAt: session.createdAt,
      updatedAt: session.updatedAt,
    })
    .from(session)
    .where(and(eq(session.userId, userId), gt(session.expiresAt, new Date())))
    .orderBy(desc(session.updatedAt))
}

/** Token of a session owned by `userId`, or null (never resolves another user's session). */
export async function findOwnSessionToken(userId: string, sessionId: string) {
  const [row] = await db
    .select({ token: session.token })
    .from(session)
    .where(and(eq(session.id, sessionId), eq(session.userId, userId)))
  return row?.token ?? null
}
