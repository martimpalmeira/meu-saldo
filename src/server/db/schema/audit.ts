import { index, pgEnum, pgTable, text, uuid } from "drizzle-orm/pg-core"
import { createdAt, id } from "./_helpers"
import { user } from "./auth"

export const AUDIT_EVENTS = [
  "login",
  "login_failed",
  "logout",
  "password_changed",
  "password_reset",
  "password_set",
  "two_factor_enabled",
  "two_factor_disabled",
  "backup_codes_regenerated",
  "session_revoked",
  "other_sessions_revoked",
  "email_verified",
  "email_change_requested",
  "data_exported",
  "account_deleted",
] as const

export type AuditEvent = (typeof AUDIT_EVENTS)[number]

export const auditEvent = pgEnum("audit_event", AUDIT_EVENTS)

/**
 * Security event history (spec 5 / 9). Never stores financial data, passwords or tokens.
 * `userId` is kept nullable with ON DELETE SET NULL so the record of an account deletion survives.
 */
export const auditLog = pgTable(
  "audit_log",
  {
    id: id(),
    userId: uuid().references(() => user.id, { onDelete: "set null" }),
    event: auditEvent().notNull(),
    ip: text(),
    userAgent: text(),
    /** Human readable device, e.g. "Chrome no Windows". */
    device: text(),
    location: text(),
    createdAt: createdAt(),
  },
  (t) => [index("audit_log_user_created_idx").on(t.userId, t.createdAt.desc())],
)
