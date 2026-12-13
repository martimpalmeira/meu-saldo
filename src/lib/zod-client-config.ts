import { z } from "zod"
import "@/lib/zod-messages"

/**
 * Zod 4 probes `new Function("")` on first parse to decide whether it may compile validators.
 * Our CSP forbids eval (no 'unsafe-eval'), so the probe is blocked and reported as a CSP issue in
 * the console. `jitless` skips the probe; client-side forms parse tiny objects, so no real cost.
 * The pt-BR messages (zod-messages) are installed here too, for forms validated in the browser.
 */
z.config({ jitless: true })
