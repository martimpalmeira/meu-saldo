import { timingSafeEqual } from "node:crypto"

/**
 * Vercel Cron sends `Authorization: Bearer <CRON_SECRET>`. Fails closed when the secret is not
 * configured; compares in constant time.
 */
export function isCronAuthorized(header: string | null, secret: string | undefined) {
  if (!secret || !header) return false
  const expected = Buffer.from(`Bearer ${secret}`)
  const received = Buffer.from(header)
  return expected.length === received.length && timingSafeEqual(expected, received)
}
