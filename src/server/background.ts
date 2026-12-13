import "server-only"

import { waitUntil } from "@vercel/functions"

/**
 * Runs a task after the response without blocking it (e-mails, audit side effects).
 * On Vercel the function stays alive until it settles; on a long-running server it simply runs.
 */
export function runInBackground(task: Promise<unknown>, label: string) {
  waitUntil(
    task.catch((error: unknown) => {
      console.error(
        `[background:${label}] failed:`,
        error instanceof Error ? error.message : "unknown",
      )
    }),
  )
}
