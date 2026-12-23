import { unstable_rethrow } from "next/navigation"
import type { ActionResult } from "@/server/actions/result"

export const OFFLINE_ERROR =
  "Você está sem internet. Conecte-se e tente de novo: nada foi alterado por enquanto."
export const UNREACHABLE_ERROR =
  "Não conseguimos falar com o servidor. Confira sua internet e tente de novo."

const changes = new EventTarget()

/** Calls `listener` after every successful change made in this page. Returns the cleanup. */
export function onDataChanged(listener: () => void) {
  changes.addEventListener("change", listener)
  return () => changes.removeEventListener("change", listener)
}

/**
 * Awaits a Server Action from the browser. Without connection the call throws instead of
 * answering; here it becomes a normal error result, so no form stays stuck in "Salvando...".
 * Redirects (e.g. the session ended) keep working.
 */
export async function callAction<T>(call: Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  try {
    const result = await call
    if (result.ok) changes.dispatchEvent(new Event("change"))
    return result
  } catch (error) {
    unstable_rethrow(error)
    return { ok: false, error: navigator.onLine ? UNREACHABLE_ERROR : OFFLINE_ERROR }
  }
}
