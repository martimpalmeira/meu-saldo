import { createEnv } from "@t3-oss/env-nextjs"
import { z } from "zod"

const flag = z
  .enum(["0", "1", "true", "false"])
  .optional()
  .transform((v) => v === "1" || v === "true")

/**
 * Typed, validated environment variables.
 * Imported by next.config.ts, so `next build` fails when a required variable is missing.
 * Services that are optional in development (Resend, Upstash, Google) are enforced at runtime
 * in production by the modules that use them (fail closed).
 */
export const env = createEnv({
  server: {
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    /** Set by Vercel: "production" | "preview" | "development". */
    VERCEL_ENV: z.enum(["production", "preview", "development"]).optional(),
    DATABASE_URL: z.url(),

    // Authentication
    BETTER_AUTH_SECRET: z.string().min(32),
    BETTER_AUTH_URL: z.url().optional(),
    GOOGLE_CLIENT_ID: z.string().min(1).optional(),
    GOOGLE_CLIENT_SECRET: z.string().min(1).optional(),
    /** Disables the Have I Been Pwned check (only for offline automated tests). */
    AUTH_DISABLE_HIBP: flag,

    // E-mail
    RESEND_API_KEY: z.string().min(1).optional(),
    EMAIL_FROM: z.string().min(3).default("Meu Saldo <onboarding@resend.dev>"),
    /**
     * resend: real delivery | console: prints to the terminal (development only)
     * file: writes JSON files to .mail-outbox/ (automated tests).
     * Defaults to resend when RESEND_API_KEY is set, otherwise console.
     */
    MAIL_TRANSPORT: z.enum(["resend", "console", "file"]).optional(),

    // Rate limiting
    UPSTASH_REDIS_REST_URL: z.url().optional(),
    UPSTASH_REDIS_REST_TOKEN: z.string().min(1).optional(),

    // Scheduled jobs (Fase 4)
    CRON_SECRET: z.string().min(16).optional(),

    // Optional observability
    SENTRY_DSN: z.url().optional(),
  },
  client: {
    NEXT_PUBLIC_APP_URL: z.url().default("http://localhost:3000"),
    /** Who answers for the service in the Termos/Privacidade (LGPD "controlador"). */
    NEXT_PUBLIC_LEGAL_NAME: z.string().min(2).optional(),
    /** Contact for privacy requests (LGPD "encarregado") and support. */
    NEXT_PUBLIC_CONTACT_EMAIL: z.email().optional(),
  },
  runtimeEnv: {
    NODE_ENV: process.env.NODE_ENV,
    VERCEL_ENV: process.env.VERCEL_ENV,
    DATABASE_URL: process.env.DATABASE_URL,
    BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET,
    BETTER_AUTH_URL: process.env.BETTER_AUTH_URL,
    GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET,
    AUTH_DISABLE_HIBP: process.env.AUTH_DISABLE_HIBP,
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    EMAIL_FROM: process.env.EMAIL_FROM,
    MAIL_TRANSPORT: process.env.MAIL_TRANSPORT,
    UPSTASH_REDIS_REST_URL: process.env.UPSTASH_REDIS_REST_URL,
    UPSTASH_REDIS_REST_TOKEN: process.env.UPSTASH_REDIS_REST_TOKEN,
    CRON_SECRET: process.env.CRON_SECRET,
    SENTRY_DSN: process.env.SENTRY_DSN,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
    NEXT_PUBLIC_LEGAL_NAME: process.env.NEXT_PUBLIC_LEGAL_NAME,
    NEXT_PUBLIC_CONTACT_EMAIL: process.env.NEXT_PUBLIC_CONTACT_EMAIL,
  },
  // Treat empty strings (e.g. `FOO=` in .env) as undefined.
  emptyStringAsUndefined: true,
  // Escape hatch for tooling that never touches runtime config (e.g. unit tests).
  skipValidation: process.env.SKIP_ENV_VALIDATION === "1",
})

/** True only for the real production deployment (not previews, not local `next start`). */
export const isProductionDeployment = env.VERCEL_ENV === "production"

/**
 * Settings whose mistakes are silent, checked when the production deployment builds and starts:
 * an http:// address would drop the `Secure` flag from the session cookie, and without
 * CRON_SECRET the daily job would be refused every day without anyone noticing.
 */
export function productionConfigProblems(config: {
  NEXT_PUBLIC_APP_URL: string
  BETTER_AUTH_URL?: string | undefined
  CRON_SECRET?: string | undefined
}): string[] {
  const problems: string[] = []
  for (const key of ["NEXT_PUBLIC_APP_URL", "BETTER_AUTH_URL"] as const) {
    const value = config[key]
    if (value && !value.startsWith("https://")) problems.push(`${key} precisa começar com https://`)
  }
  if (!config.CRON_SECRET) problems.push("CRON_SECRET não definido (o job diário seria recusado)")
  return problems
}

if (isProductionDeployment && process.env.SKIP_ENV_VALIDATION !== "1") {
  const problems = productionConfigProblems(env)
  if (problems.length) {
    throw new Error(`Configuração de produção incompleta:\n- ${problems.join("\n- ")}`)
  }
}
