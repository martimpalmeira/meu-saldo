import { createHmac } from "node:crypto"

/** RFC 6238 TOTP (SHA-1, 6 digits, 30 s), used by tests to act as the authenticator app. */
function base32Decode(input: string): Buffer {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"
  const clean = input.replace(/=+$/, "").toUpperCase()
  let bits = 0
  let value = 0
  const out: number[] = []
  for (const char of clean) {
    const idx = alphabet.indexOf(char)
    if (idx === -1) throw new Error("Invalid base32 character")
    value = (value << 5) | idx
    bits += 5
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff)
      bits -= 8
    }
  }
  return Buffer.from(out)
}

export function totp(secret: string, time = Date.now(), period = 30, digits = 6): string {
  const counter = Math.floor(time / 1000 / period)
  const buf = Buffer.alloc(8)
  buf.writeBigUInt64BE(BigInt(counter))
  const hmac = createHmac("sha1", base32Decode(secret)).update(buf).digest()
  const offset = hmac[hmac.length - 1]! & 0x0f
  const code = (hmac.readUInt32BE(offset) & 0x7fffffff) % 10 ** digits
  return code.toString().padStart(digits, "0")
}

export function secretFromUri(totpURI: string): string {
  const secret = new URL(totpURI).searchParams.get("secret")
  if (!secret) throw new Error("totpURI without secret")
  return secret
}
