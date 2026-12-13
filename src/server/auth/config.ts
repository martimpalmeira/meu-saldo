export { PASSWORD_MAX, PASSWORD_MIN } from "@/lib/validators/auth"

/**
 * Rate limits for Better Auth endpoints (per IP). Keys are endpoint paths; `*` matches a prefix.
 * Window in seconds.
 */
export const AUTH_RATE_LIMITS = {
  "/sign-in/email": { window: 60, max: 5 },
  "/sign-in/social": { window: 60, max: 10 },
  "/sign-up/email": { window: 600, max: 5 },
  "/request-password-reset": { window: 600, max: 3 },
  "/reset-password": { window: 600, max: 5 },
  "/send-verification-email": { window: 600, max: 3 },
  "/verify-email": { window: 600, max: 10 },
  "/change-password": { window: 600, max: 5 },
  "/two-factor/*": { window: 60, max: 5 },
} as const
