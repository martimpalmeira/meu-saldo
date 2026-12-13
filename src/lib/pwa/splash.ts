/**
 * iOS launch screens (spec 9: splash). Safari needs one image per screen size, matched by a
 * media query. Android builds its splash from the manifest (icon + background_color).
 */
export const SPLASH_SCREENS = [
  { width: 440, height: 956, ratio: 3 }, // iPhone 16 Pro Max
  { width: 402, height: 874, ratio: 3 }, // iPhone 16 Pro
  { width: 430, height: 932, ratio: 3 }, // iPhone 14 Pro Max – 16 Plus
  { width: 393, height: 852, ratio: 3 }, // iPhone 14 Pro – 16
  { width: 428, height: 926, ratio: 3 }, // iPhone 12/13 Pro Max, 14 Plus
  { width: 390, height: 844, ratio: 3 }, // iPhone 12–14
  { width: 375, height: 812, ratio: 3 }, // iPhone X–11 Pro, 12/13 mini
  { width: 414, height: 896, ratio: 3 }, // iPhone XS Max, 11 Pro Max
  { width: 414, height: 896, ratio: 2 }, // iPhone XR, 11
  { width: 375, height: 667, ratio: 2 }, // iPhone SE (2nd/3rd), 8
  { width: 820, height: 1180, ratio: 2 }, // iPad Air 10.9"
  { width: 1024, height: 1366, ratio: 2 }, // iPad Pro 12.9"
] as const

export const splashName = (s: (typeof SPLASH_SCREENS)[number]) =>
  `splash-${s.width * s.ratio}x${s.height * s.ratio}.png`

export const splashStartupImages = () =>
  SPLASH_SCREENS.map((s) => ({
    url: `/splash/${splashName(s)}`,
    media: `(device-width: ${s.width}px) and (device-height: ${s.height}px) and (-webkit-device-pixel-ratio: ${s.ratio}) and (orientation: portrait)`,
  }))
