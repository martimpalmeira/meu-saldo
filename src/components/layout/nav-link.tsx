"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"

/**
 * Link of the main navigation: loads the whole page as soon as the user points at it, touches it
 * or focuses it, so it is usually ready by the time of the click. The client cache (staleTimes in
 * next.config.ts) avoids repeated requests, and every change made in the app clears it.
 */
export function NavLink({ href, ...props }: React.ComponentProps<typeof Link> & { href: string }) {
  const router = useRouter()
  const load = () => router.prefetch(href as never, { kind: "full" } as never)
  return (
    <Link
      href={href as never}
      {...props}
      onPointerEnter={load}
      onTouchStart={load}
      onFocus={load}
    />
  )
}
