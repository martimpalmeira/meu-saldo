import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { QuickAddProvider } from "@/components/forms/quick-add"
import { AppHeader } from "@/components/layout/app-header"
import { AppSidebar } from "@/components/layout/app-sidebar"
import { BottomNav } from "@/components/layout/bottom-nav"
import { ThemeSync } from "@/components/layout/theme-sync"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { requireSession } from "@/server/auth/session"
import { getPreferences } from "@/server/data/preferences"

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const { user } = await requireSession()
  const prefs = await getPreferences(user.id)
  // First access: guided setup (spec 7.2). Skipping it also marks it as done.
  if (!prefs.onboardingCompletedAt) redirect("/onboarding")
  // Remembers a collapsed sidebar across reloads (cookie written by SidebarProvider).
  const sidebarOpen = (await cookies()).get("sidebar_state")?.value !== "false"

  return (
    <QuickAddProvider>
      <SidebarProvider defaultOpen={sidebarOpen}>
        <a
          href="#conteudo"
          className="sr-only z-50 rounded-lg bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
        >
          Pular para o conteúdo
        </a>
        <AppSidebar />
        <SidebarInset className="min-w-0 bg-background">
          <AppHeader user={{ name: user.name, email: user.email, image: user.image ?? null }} />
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
