import { test as base } from "@playwright/test"

let counter = 0

/**
 * Every test gets its own client IP (x-forwarded-for), so tests never share
 * rate-limit buckets, while the limits themselves stay exactly as in production.
 */
export const test = base.extend({
  context: async ({ context }, provide, testInfo) => {
    counter += 1
    const n = (testInfo.workerIndex * 97 + counter) % 250
    const ip = `10.${testInfo.parallelIndex % 250}.${n}.${(Date.now() % 250) + 1}`
    await context.setExtraHTTPHeaders({ "x-forwarded-for": ip })
    await provide(context)
  },
})

export { expect } from "@playwright/test"
