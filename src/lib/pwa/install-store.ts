/**
 * Browser-wide PWA install state. `beforeinstallprompt` fires once, early, so it is captured
 * here at module load (imported by the app Providers) and any component can use it later.
 */

export type InstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>
}

export type Platform = "ios" | "android" | "desktop"

export type InstallState = {
  /** The browser offers its own install dialog (Chrome, Edge, Samsung Internet...). */
  promptEvent: InstallPromptEvent | null
  /** Running as the installed app, or installed during this visit. */
  installed: boolean
}

let state: InstallState = { promptEvent: null, installed: false }
const listeners = new Set<() => void>()

function set(next: Partial<InstallState>) {
  state = { ...state, ...next }
  for (const listener of listeners) listener()
}

export function isStandalone() {
  if (typeof window === "undefined") return false
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

export function detectPlatform(): Platform {
  const ua = navigator.userAgent
  if (/iPhone|iPad|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1)) {
    return "ios"
  }
  if (/Android/.test(ua)) return "android"
  return "desktop"
}

let started = false
export function startInstallListeners() {
  if (started || typeof window === "undefined") return
  started = true
  set({ installed: isStandalone() })
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault()
    set({ promptEvent: e as InstallPromptEvent })
  })
  window.addEventListener("appinstalled", () => set({ installed: true, promptEvent: null }))
}

export const installStore = {
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },
  get: () => state,
  /** Opens the browser's install dialog. Returns true when the person accepted. */
  async prompt() {
    const event = state.promptEvent
    if (!event) return false
    await event.prompt()
    const { outcome } = await event.userChoice
    set({ promptEvent: null, installed: outcome === "accepted" || state.installed })
    return outcome === "accepted"
  },
}

const SERVER_STATE: InstallState = { promptEvent: null, installed: false }
export const getServerInstallState = () => SERVER_STATE

startInstallListeners()
