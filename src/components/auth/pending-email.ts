"use client"

/**
 * Keeps the e-mail typed at sign-up/sign-in in sessionStorage (never in the URL),
 * so the "check your inbox" screen can offer "resend".
 */
const KEY = "meu-saldo:pending-email"

export const pendingEmail = {
  set(email: string) {
    try {
      sessionStorage.setItem(KEY, email)
    } catch {}
  },
  get(): string | null {
    try {
      return sessionStorage.getItem(KEY)
    } catch {
      return null
    }
  },
  clear() {
    try {
      sessionStorage.removeItem(KEY)
    } catch {}
  },
}
