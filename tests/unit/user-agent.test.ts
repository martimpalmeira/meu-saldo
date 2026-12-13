import { describe, expect, it } from "vitest"
import { describeDevice, parseUserAgent } from "@/lib/user-agent"

const UA = {
  chromeWindows:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36",
  edgeWindows:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36 Edg/140.0",
  safariIphone:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
  chromeIphone:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/140.0 Mobile/15E148 Safari/604.1",
  samsungAndroid:
    "Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0 Mobile Safari/537.36",
  firefoxMac: "Mozilla/5.0 (Macintosh; Intel Mac OS X 14.5; rv:132.0) Gecko/20100101 Firefox/132.0",
}

describe("describeDevice", () => {
  it.each([
    [UA.chromeWindows, "Chrome no Windows"],
    [UA.edgeWindows, "Edge no Windows"],
    [UA.safariIphone, "Safari no iPhone"],
    [UA.chromeIphone, "Chrome no iPhone"],
    [UA.samsungAndroid, "Samsung Internet no Android"],
    [UA.firefoxMac, "Firefox no macOS"],
  ])("%#: %s", (ua, expected) => {
    expect(describeDevice(ua)).toBe(expected)
  })

  it("handles missing or unknown agents", () => {
    expect(describeDevice(null)).toBe("Aparelho desconhecido")
    expect(describeDevice("curl/8.0")).toBe("Aparelho desconhecido")
  })
})

describe("parseUserAgent", () => {
  it("flags phones as mobile", () => {
    expect(parseUserAgent(UA.safariIphone).mobile).toBe(true)
    expect(parseUserAgent(UA.samsungAndroid).mobile).toBe(true)
    expect(parseUserAgent(UA.chromeWindows).mobile).toBe(false)
  })
})
