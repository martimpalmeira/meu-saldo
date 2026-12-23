import "server-only"

import { Ratelimit } from "@upstash/ratelimit"
import { Redis } from "@upstash/redis"
import { env, isProductionDeployment } from "@/lib/env"

export type RateRule = {
  /** Window length in seconds. */
  window: number
  /** Maximum requests per window. */
  max: number
}

export type RateResult = { allowed: boolean; retryAfter: number }

/** Named limits for actions outside Better Auth (exports, e-mails...). */
export const RATE_LIMITS = {
  sendEmail: { window: 600, max: 5 },
  securityAction: { window: 600, max: 10 },
  /** PDF and CSV of a report: several periods in a row is normal use. */
  export: { window: 3600, max: 30 },
  /** Full LGPD export (ZIP with everything): heavier, rarely needed. */
  dataExport: { window: 3600, max: 5 },
  /** Batches of entries made offline (up to 25 each); retries included. */
  offlineSync: { window: 60, max: 20 },
  /** Everyday writes (accounts, categories...): generous, only stops abuse. */
  mutation: { window: 60, max: 120 },
} satisfies Record<string, RateRule>

type Limiter = { consume: (key: string, rule: RateRule) => Promise<RateResult> }

/** In-memory fixed window. Fine for local development and tests; not shared between instances. */
export function createMemoryLimiter(now: () => number = Date.now): Limiter & { reset: () => void } {
  const buckets = new Map<string, { count: number; resetAt: number }>()
  return {
    async consume(key, rule) {
      const t = now()
      const bucketKey = `${key}:${rule.window}:${rule.max}`
      const current = buckets.get(bucketKey)
      if (!current || current.resetAt <= t) {
        buckets.set(bucketKey, { count: 1, resetAt: t + rule.window * 1000 })
        return { allowed: true, retryAfter: 0 }
      }
      if (current.count >= rule.max) {
        return { allowed: false, retryAfter: Math.ceil((current.resetAt - t) / 1000) }
      }
      current.count += 1
      return { allowed: true, retryAfter: 0 }
    },
    reset: () => buckets.clear(),
  }
}

function createUpstashLimiter(url: string, token: string): Limiter {
  const redis = new Redis({ url, token })
  const limiters = new Map<string, Ratelimit>()
  return {
    async consume(key, rule) {
      const id = `${rule.max}/${rule.window}`
      let limiter = limiters.get(id)
      if (!limiter) {
        limiter = new Ratelimit({
          redis,
          limiter: Ratelimit.slidingWindow(rule.max, `${rule.window} s`),
          prefix: `meusaldo:rl:${id}`,
          analytics: false,
        })
        limiters.set(id, limiter)
      }
      const res = await limiter.limit(key)
      return {
        allowed: res.success,
        retryAfter: res.success ? 0 : Math.max(1, Math.ceil((res.reset - Date.now()) / 1000)),
      }
    },
  }
}

const globalForLimiter = globalThis as unknown as { __meuSaldoLimiter?: Limiter }

function getLimiter(): Limiter {
  if (globalForLimiter.__meuSaldoLimiter) return globalForLimiter.__meuSaldoLimiter
  let limiter: Limiter
  if (env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN) {
    limiter = createUpstashLimiter(env.UPSTASH_REDIS_REST_URL, env.UPSTASH_REDIS_REST_TOKEN)
  } else {
    // Fail closed: production must use a shared store.
    if (isProductionDeployment)
      throw new Error("Rate limiting requires Upstash Redis in production")
    limiter = createMemoryLimiter()
  }
  globalForLimiter.__meuSaldoLimiter = limiter
  return limiter
}

/** Consumes one request for `key` under `rule`. */
export function consumeRateLimit(key: string, rule: RateRule): Promise<RateResult> {
  return getLimiter().consume(key, rule)
}
