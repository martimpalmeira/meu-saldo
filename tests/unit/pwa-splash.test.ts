import { describe, expect, it } from "vitest"
import { SPLASH_SCREENS, splashName, splashStartupImages } from "@/lib/pwa/splash"

describe("iOS launch screens", () => {
  it("has one unique image per screen and a portrait media query for each", () => {
    const names = SPLASH_SCREENS.map(splashName)
    expect(new Set(names).size).toBe(names.length)
    const images = splashStartupImages()
    expect(images).toHaveLength(SPLASH_SCREENS.length)
    expect(new Set(images.map((i) => i.media)).size).toBe(images.length)
    expect(images[0]).toEqual({
      url: "/splash/splash-1320x2868.png",
      media:
        "(device-width: 440px) and (device-height: 956px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)",
    })
  })
})
