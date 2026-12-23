import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { Suspense } from "react"
import { QuickAddProvider } from "@/components/forms/quick-add"
import { AppHeader } from "@/components/layout/app-header"
import { AppSidebar } from "@/components/layout/app-sidebar"
import { BottomNav } from "@/components/layout/bottom-nav"
import { NotificationBell } from "@/components/layout/notification-bell"
import { ThemeSync } from "@/components/layout/theme-sync"
import { ConnectionStatus } from "@/components/offline/connection-status"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { requireSession } from "@/server/auth/session"
import { type IsoDate, todayInTimeZone } from "@/lib/dates"
import { checkUserInvoiceDueAlerts, countUnread } from "@/server/data/notifications"
import { getPreferences } from "@/server/data/preferences"

/** Loads on its own, so the page never waits for the counter. */
async function UnreadBell({ userId, today }: { userId: string; today: IsoDate }) {
  // Invoices due soon show up in the bell even before the daily cron runs (idempotent).
  await checkUserInvoiceDueAlerts(userId, today)
  return <NotificationBell unread={await countUnread(userId)} />
}

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const { user } = await requireSession()
  const prefs = await getPreferences(user.id)
  // First access: guided setup (spec 7.2). Skipping it also marks it as done.
  if (!prefs.onboardingCompletedAt) redirect("/onboarding")
  // Remembers a collapsed sidebar across reloads (cookie written by SidebarProvider).
  const sidebarOpen = (await cookies()).get("sidebar_state")?.value !== "false"

  return (
    <QuickAddProvider userId={user.id}>
      <SidebarProvider defaultOpen={sidebarOpen}>
        <a
          href="#conteudo"
          className="sr-only z-50 rounded-lg bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
        >
          Pular para o conteúdo
        </a>
        <AppSidebar />
        <SidebarInset className="min-w-0 bg-background">
          <AppHeader
            userId={user.id}
            user={{ name: user.name, email: user.email, image: user.image ?? null }}
            bell={
              <Suspense fallback={<NotificationBell />}>
                <UnreadBell userId={user.id} today={todayInTimeZone(prefs.timezone)} />
              </Suspense>
            }
          />
          <ConnectionStatus userId={user.id} />
          <main
            id="conteudo"
            tabIndex={-1}
            className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-28 outline-none md:px-6 md:pb-10"
          >
            {children}
          </main>
        </SidebarInset>
        <BottomNav />
        <ThemeSync theme={prefs.theme} />
      </SidebarProvider>
    </QuickAddProvider>
  )
}
