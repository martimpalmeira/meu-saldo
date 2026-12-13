import { describeDevice } from "@/lib/user-agent"

const MAX_UA_LENGTH = 400

/** First public client IP from proxy headers (Vercel sets x-forwarded-for / x-real-ip). */
export function getClientIp(headers: Headers): string | null {
  const forwarded = (headers.get("x-vercel-forwarded-for") ?? headers.get("x-forwarded-for"))
    ?.split(",")[0]
    ?.trim()
  return forwarded || headers.get("x-real-ip") || null
}

/** Approximate location from Vercel geo headers, e.g. "São Paulo, SP, BR". */
export function getApproxLocation(headers: Headers): string | null {
  const decode = (v: string | null) => {
    if (!v) return null
    try {
      return decodeURIComponent(v)
    } catch {
      return v
    }
  }
  const parts = [
    decode(headers.get("x-vercel-ip-city")),
    headers.get("x-vercel-ip-country-region"),
    headers.get("x-vercel-ip-country"),
  ].filter((p): p is string => !!p)
  return parts.length ? parts.join(", ") : null
}

export function getRequestInfo(headers: Headers | undefined | null) {
  if (!headers) return { ip: null, userAgent: null, device: null, location: null }
  const userAgent = headers.get("user-agent")?.slice(0, MAX_UA_LENGTH) ?? null
  return {
    ip: getClientIp(headers),
    userAgent,
    device: describeDevice(userAgent),
    location: getApproxLocation(headers),
  }
}
