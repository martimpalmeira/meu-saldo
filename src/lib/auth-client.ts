"use client"

import { twoFactorClient } from "better-auth/client/plugins"
import { createAuthClient } from "better-auth/react"

/** Browser auth client. Same-origin: no baseURL needed. */
export const authClient = createAuthClient({
  plugins: [twoFactorClient()],
})
