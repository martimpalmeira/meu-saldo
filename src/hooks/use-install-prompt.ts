"use client"

import { useSyncExternalStore } from "react"
import {
  detectPlatform,
  getServerInstallState,
  installStore,
  type Platform,
} from "@/lib/pwa/install-store"

const subscribeNoop = () => () => {}

/** Install state for the PWA prompts: native dialog when available, platform for instructions. */
export function useInstallPrompt() {
  const state = useSyncExternalStore(
    installStore.subscribe,
    installStore.get,
    getServerInstallState,
  )
  const platform = useSyncExternalStore<Platform | null>(subscribeNoop, detectPlatform, () => null)
  return {
    platform,
    installed: state.installed,
    canPrompt: state.promptEvent !== null,
    prompt: installStore.prompt,
  }
}
