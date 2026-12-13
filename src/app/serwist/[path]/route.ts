import { spawnSync } from "node:child_process"
import { randomUUID } from "node:crypto"
import { createSerwistRoute } from "@serwist/turbopack"

/** Changes on every deploy, so the precached offline page is refreshed with the new build. */
function buildRevision() {
  if (process.env.VERCEL_GIT_COMMIT_SHA) return process.env.VERCEL_GIT_COMMIT_SHA
  const git = spawnSync("git", ["rev-parse", "HEAD"], { encoding: "utf-8" })
  return git.status === 0 && git.stdout.trim() ? git.stdout.trim() : randomUUID()
}

/** Serves the service worker built from src/app/sw.ts at /serwist/sw.js (Serwist + Turbopack). */
export const { dynamic, dynamicParams, revalidate, generateStaticParams, GET } = createSerwistRoute(
  {
    swSrc: "src/app/sw.ts",
    useNativeEsbuild: true,
    // Light install (mobile data): styles, the brand font and public files, enough for the offline
    // page. JavaScript chunks are cached the first time they are used (see sw.ts).
    globPatterns: [".next/static/**/*.css", ".next/static/media/*.woff2", "public/**/*"],
    additionalPrecacheEntries: [{ url: "/offline", revision: buildRevision() }],
  },
)
