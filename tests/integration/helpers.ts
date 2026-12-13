import { vi } from "vitest"
import { auth } from "@/server/auth"
import { outbox } from "./setup"

let counter = 0
export const PASSWORD = "uma frase bem longa 42!"

export function uniqueEmail(prefix = "pessoa") {
  counter += 1
  return `${prefix}.${Date.now()}.${counter}@exemplo.com.br`
}

export async function waitForMail(to: string, template: string) {
  return vi.waitFor(
    () => {
      const mail = outbox.find((m) => m.to === to && m.template === template)
      if (!mail) throw new Error(`no ${template} e-mail for ${to}`)
      return mail
    },
    { timeout: 5000, interval: 25 },
  )
}

/** "name=value; name2=value2" from a response's Set-Cookie headers. */
export function cookieHeader(res: Response, previous = "") {
  const jar = new Map<string, string>()
  for (const part of previous.split(/;\s*/).filter(Boolean)) {
    const [k, ...v] = part.split("=")
    jar.set(k!, v.join("="))
  }
  for (const line of res.headers.getSetCookie()) {
    const [pair] = line.split(";")
    const [k, ...v] = pair!.split("=")
    const value = v.join("=")
    if (/max-age=0/i.test(line) || value === "") jar.delete(k!)
    else jar.set(k!, value)
  }
  return [...jar].map(([k, v]) => `${k}=${v}`).join("; ")
}

export function requestHeaders(cookie = "", ip = "203.0.113.10") {
  return new Headers({
    cookie,
    "x-forwarded-for": ip,
    "user-agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36",
    origin: "http://localhost:3000",
  })
}

/** Signs up and confirms the e-mail through the real verification link. Returns the session cookie. */
export async function createVerifiedUser(name = "Ana Teste") {
  const email = uniqueEmail()
  await auth.api.signUpEmail({
    body: { name, email, password: PASSWORD },
    headers: requestHeaders(),
  })
  const mail = await waitForMail(email, "verifyEmail")
  const url = new URL(String(mail.data.url))
  const res = await auth.handler(new Request(url, { headers: requestHeaders() }))
  const cookie = cookieHeader(res)
  const session = await auth.api.getSession({ headers: requestHeaders(cookie) })
  if (!session) throw new Error("verification did not sign the user in")
  return { email, cookie, session }
}

export async function signIn(email: string, password = PASSWORD, cookie = "") {
  const res = await auth.api.signInEmail({
    body: { email, password },
    headers: requestHeaders(cookie),
    asResponse: true,
  })
  return {
    res,
    cookie: cookieHeader(res, cookie),
    body: (await res.clone().json()) as Record<string, unknown>,
  }
}
