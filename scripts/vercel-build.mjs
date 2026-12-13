// Build command on Vercel (vercel.json): applies pending migrations, then builds.
// Production always migrates. Previews only with MIGRATE_ON_PREVIEW=1, meant for setups where each
// preview has its own database branch (Neon integration): a pull request must never change the
// production database just because a preview was deployed.
import { spawnSync } from "node:child_process"

const env = process.env.VERCEL_ENV
const migrate =
  env === "production" || (env === "preview" && process.env.MIGRATE_ON_PREVIEW === "1")

function run(command, args) {
  const result = spawnSync(command, args, { stdio: "inherit", shell: process.platform === "win32" })
  if (result.status !== 0) process.exit(result.status ?? 1)
}

if (migrate) {
  console.warn(`[vercel-build] ${env}: aplicando migrações do banco...`)
  run("pnpm", ["exec", "drizzle-kit", "migrate"])
} else {
  console.warn(`[vercel-build] ${env ?? "local"}: migrações puladas.`)
}
run("pnpm", ["exec", "next", "build"])
