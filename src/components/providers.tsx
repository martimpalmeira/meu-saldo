"use client"

import { SerwistProvider } from "@serwist/turbopack/react"
import { ThemeProvider } from "next-themes"
import { Toaster } from "@/components/ui/sonner"
// Side effect: starts listening for the PWA install prompt as early as possible.
import "@/lib/pwa/install-store"
// Side effect: no eval probe from Zod (blocked by the CSP).
import "@/lib/zod-client-config"
import { TooltipProvider } from "@/components/ui/tooltip"

export function Providers({ children, nonce }: { children: React.ReactNode; nonce?: string }) {
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
      storageKey="meu-saldo-theme"
      nonce={nonce}
      // React 19 warns about <script> rendered by client components. The script only needs
      // to run from the server HTML (before first paint), so it is inert on the client.
      scriptProps={{ type: typeof window === "undefined" ? "text/javascript" : "text/plain" }}
    >
      {/* PWA (spec 4/9): registers /serwist/sw.js. Pages are never cached on navigation and an
          "online" event never reloads (it would wipe a form being filled in). Off in development. */}
      <SerwistProvider
        swUrl="/serwist/sw.js"
        disable={process.env.NODE_ENV === "development"}
        cacheOnNavigation={false}
        reloadOnOnline={false}
      >
        <TooltipProvider delayDuration={300}>
          {children}
          <Toaster position="top-center" richColors closeButton />
        </TooltipProvider>
      </SerwistProvider>
    </ThemeProvider>
  )
}
