/**
 * Lightweight password strength estimate for the sign-up meter (no 800 KB dictionary).
 * Server-side protection comes from the minimum length and the Have I Been Pwned check.
 */

export type PasswordStrength = {
  score: 0 | 1 | 2 | 3 | 4
  label: "Muito fraca" | "Fraca" | "Razoável" | "Boa" | "Forte"
  tips: string[]
}

const COMMON = [
  "123456",
  "12345678",
  "senha",
  "password",
  "qwerty",
  "abc123",
  "111111",
  "iloveyou",
  "admin",
  "brasil",
  "meusaldo",
]

const LABELS = ["Muito fraca", "Fraca", "Razoável", "Boa", "Forte"] as const

export function estimatePasswordStrength(
  password: string,
  context: string[] = [],
): PasswordStrength {
  if (!password) return { score: 0, label: LABELS[0], tips: [] }
  const tips: string[] = []
  const lower = password.toLowerCase()
  let points = 0

  if (password.length >= 8) points += 1
  if (password.length >= 12) points += 1
  if (password.length >= 16) points += 1
  else tips.push("Senhas longas são mais seguras: tente uma frase com 3 ou 4 palavras.")

  const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((re) => re.test(password)).length
  if (classes >= 3) points += 1
  else tips.push("Misture letras, números e símbolos.")

  const unique = new Set(password).size
  if (unique <= 3) points -= 2
  if (/(.)\1{2,}/.test(password)) {
    points -= 1
    tips.push("Evite repetir o mesmo caractere.")
  }
  if (/(0123|1234|2345|3456|4567|5678|6789|abcd|qwer|asdf)/i.test(password)) {
    points -= 1
    tips.push("Evite sequências como 1234 ou abcd.")
  }
  const personal = context
    .map((c) => c.toLowerCase().trim())
    .flatMap((c) => c.split(/[\s@._-]+/))
    .filter((c) => c.length >= 3)
  if (COMMON.some((c) => lower.includes(c)) || personal.some((c) => lower.includes(c))) {
    points -= 2
    tips.push("Não use senhas comuns, seu nome ou seu e-mail.")
  }
  if (password.length < 8) points = Math.min(points, 0)

  const score = Math.max(0, Math.min(4, points)) as PasswordStrength["score"]
  return { score, label: LABELS[score], tips: tips.slice(0, 2) }
}
