/** Tiny, dependency-free user agent summary for the "active sessions" list and alerts. */

const BROWSERS: [RegExp, string][] = [
  [/Edg(e|A|iOS)?\//, "Edge"],
  [/OPR\/|Opera/, "Opera"],
  [/SamsungBrowser\//, "Samsung Internet"],
  [/Firefox\/|FxiOS\//, "Firefox"],
  [/CriOS\/|Chrome\//, "Chrome"],
  [/Safari\//, "Safari"],
]

const SYSTEMS: [RegExp, string][] = [
  [/iPhone/, "iPhone"],
  [/iPad/, "iPad"],
  [/Android/, "Android"],
  [/Windows/, "Windows"],
  [/CrOS/, "ChromeOS"],
  [/Mac OS X|Macintosh/, "macOS"],
  [/Linux/, "Linux"],
]

export type DeviceInfo = { browser: string | null; os: string | null; mobile: boolean }

export function parseUserAgent(ua: string | null | undefined): DeviceInfo {
  if (!ua) return { browser: null, os: null, mobile: false }
  const browser = BROWSERS.find(([re]) => re.test(ua))?.[1] ?? null
  const os = SYSTEMS.find(([re]) => re.test(ua))?.[1] ?? null
  const mobile = /Mobi|iPhone|Android|iPad/.test(ua)
  return { browser, os, mobile }
}

/** "Chrome no Windows", "Safari no iPhone", or "Aparelho desconhecido". */
export function describeDevice(ua: string | null | undefined): string {
  const { browser, os } = parseUserAgent(ua)
  if (browser && os) return `${browser} no ${os}`
  if (browser) return browser
  if (os) return os
  return "Aparelho desconhecido"
}
