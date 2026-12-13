import { describe, expect, it } from "vitest"
import { productionConfigProblems } from "@/lib/env"

describe("production configuration checks", () => {
  it("accepts a complete HTTPS setup", () => {
    expect(
      productionConfigProblems({
        NEXT_PUBLIC_APP_URL: "https://meusaldo.app",
        BETTER_AUTH_URL: "https://meusaldo.app",
        CRON_SECRET: "a".repeat(64),
      }),
    ).toEqual([])
  })

  it("flags http addresses (session cookie would lose Secure) and a missing cron secret", () => {
    expect(
      productionConfigProblems({
        NEXT_PUBLIC_APP_URL: "http://meusaldo.app",
        BETTER_AUTH_URL: "http://meusaldo.app",
      }),
    ).toEqual([
      "NEXT_PUBLIC_APP_URL precisa começar com https://",
      "BETTER_AUTH_URL precisa começar com https://",
      "CRON_SECRET não definido (o job diário seria recusado)",
    ])
  })
})
