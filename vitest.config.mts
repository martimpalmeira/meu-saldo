import { fileURLToPath } from "node:url"
import react from "@vitejs/plugin-react"
import tsconfigPaths from "vite-tsconfig-paths"
import { defineConfig } from "vitest/config"

/** Local Docker Postgres (docker compose up -d) by default; CI sets TEST_DATABASE_URL. */
const testDatabaseUrl =
  process.env.TEST_DATABASE_URL ?? "postgres://meusaldo:meusaldo@localhost:5433/meusaldo_test"

const integrationEnv = {
  SKIP_ENV_VALIDATION: "0",
  TEST_DATABASE_URL: testDatabaseUrl,
  DATABASE_URL: testDatabaseUrl,
  BETTER_AUTH_SECRET: "integration-tests-secret-0123456789abcdef",
  BETTER_AUTH_URL: "http://localhost:3000",
  NEXT_PUBLIC_APP_URL: "http://localhost:3000",
  AUTH_DISABLE_HIBP: "1",
  MAIL_TRANSPORT: "console",
  // Optional services stay off so tests never reach the network.
  GOOGLE_CLIENT_ID: "",
  GOOGLE_CLIENT_SECRET: "",
  UPSTASH_REDIS_REST_URL: "",
  UPSTASH_REDIS_REST_TOKEN: "",
  RESEND_API_KEY: "",
  VERCEL_ENV: "",
}

export default defineConfig({
  plugins: [tsconfigPaths(), react()],
  resolve: {
    // `server-only` throws outside the React Server bundle; tests import server modules directly.
    alias: {
      "server-only": fileURLToPath(new URL("./tests/stubs/server-only.ts", import.meta.url)),
    },
  },
  test: {
    env: { SKIP_ENV_VALIDATION: "1" },
    // `pnpm test:coverage` runs every project (needs Postgres) and fails below these numbers.
    coverage: {
      provider: "v8",
      include: ["src/lib/**", "src/server/**"],
      exclude: [
        "src/server/db/migrations/**",
        "src/lib/env.ts",
        // Browser-only modules, exercised by the E2E suite (Playwright), not by Vitest.
        "src/lib/pwa/install-store.ts",
        "src/lib/offline/storage.ts",
        "src/lib/auth-client.ts",
        "src/lib/zod-client-config.ts",
        // CLI entry point; the seed itself (services/demo-user.ts) is covered.
        "src/server/db/seed.ts",
      ],
      reporter: ["text-summary", "html", "json-summary"],
      // Spec 12, Fase 10: business rules >= 80%.
      thresholds: {
        lines: 85,
        statements: 85,
        functions: 85,
        branches: 80,
        "src/lib/**": { lines: 85, statements: 85, functions: 85, branches: 80 },
        "src/server/{data,insights,services}/**": {
          lines: 90,
          statements: 90,
          functions: 90,
          branches: 80,
        },
        // The uncovered branches left here are defensive `??` fallbacks for impossible rows.
        "src/server/reports/**": { lines: 90, statements: 90, functions: 90, branches: 75 },
      },
    },
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          environment: "node",
          include: ["tests/unit/**/*.test.{ts,tsx}"],
        },
      },
      {
        extends: true,
        test: {
          // Needs Postgres: `docker compose up -d` locally, a service container in CI.
          name: "integration",
          environment: "node",
          include: ["tests/integration/**/*.test.ts"],
          env: integrationEnv,
          globalSetup: ["./tests/integration/global-setup.ts"],
          setupFiles: ["./tests/integration/setup.ts"],
          fileParallelism: false,
          testTimeout: 20_000,
          hookTimeout: 60_000,
        },
      },
      {
        extends: true,
        test: {
          name: "dom",
          environment: "jsdom",
          include: ["tests/components/**/*.test.tsx"],
          setupFiles: ["./tests/setup-dom.ts"],
        },
      },
    ],
  },
})
