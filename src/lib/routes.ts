/** Route groups shared by the proxy, auth pages and tests. */

export const PROTECTED_PREFIXES = [
  "/inicio",
  "/transacoes",
  "/contas",
  "/cartoes",
  "/categorias",
  "/orcamentos",
  "/metas",
  "/recorrentes",
  "/relatorios",
  "/notificacoes",
  "/configuracoes",
  "/mais",
  "/onboarding",
] as const

export function isProtectedPath(pathname: string) {
  return PROTECTED_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))
}

/**
 * Only same-site relative paths are accepted as post-login destinations (no open redirects).
 * Returns the fallback for anything else.
 */
export function safeRedirectPath(value: string | null | undefined, fallback = "/inicio") {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) {
    return fallback
  }
  try {
    const url = new URL(value, "http://local.invalid")
    if (url.origin !== "http://local.invalid") return fallback
    return `${url.pathname}${url.search}${url.hash}`
  } catch {
    return fallback
  }
}
