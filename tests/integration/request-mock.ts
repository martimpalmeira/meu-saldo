/**
 * Minimal stand-in for next/headers inside Server Action tests: one "current request" whose
 * cookie jar is updated when Better Auth sets cookies (like the browser would).
 */
export const current = { headers: new Headers() }

function readJar() {
  const jar = new Map<string, string>()
  for (const part of (current.headers.get("cookie") ?? "").split(/;\s*/).filter(Boolean)) {
    const [k, ...v] = part.split("=")
    jar.set(k!, v.join("="))
  }
  return jar
}

function writeJar(jar: Map<string, string>) {
  current.headers.set("cookie", [...jar].map(([k, v]) => `${k}=${v}`).join("; "))
}

export const nextHeadersMock = {
  headers: async () => current.headers,
  cookies: async () => ({
    get: (name: string) => {
      const value = readJar().get(name)
      return value === undefined ? undefined : { name, value }
    },
    getAll: () => [...readJar()].map(([name, value]) => ({ name, value })),
    set: (name: string, value: string, options?: { maxAge?: number }) => {
      const jar = readJar()
      if (!value || options?.maxAge === 0) jar.delete(name)
      else jar.set(name, value)
      writeJar(jar)
    },
    toString: () => current.headers.get("cookie") ?? "",
  }),
}
