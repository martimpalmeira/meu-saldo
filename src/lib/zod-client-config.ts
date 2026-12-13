import { z } from "zod"

/**
 * Zod 4 probes `new Function("")` on first parse to decide whether it may compile validators.
 * Our CSP forbids eval (no 'unsafe-eval'), so the probe is blocked and reported as a CSP issue in
 * the console. `jitless` skips the probe; client-side forms parse tiny objects, so no real cost.
 */
z.config({ jitless: true })
