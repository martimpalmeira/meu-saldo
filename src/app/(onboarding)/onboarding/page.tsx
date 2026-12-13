import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { type OnboardingCategory, OnboardingFlow } from "@/components/onboarding/onboarding-flow"
import { requireSession } from "@/server/auth/session"
import { listAccounts } from "@/server/data/accounts"
import { listCategories } from "@/server/data/categories"
import { getPreferences } from "@/server/data/preferences"

export const metadata: Metadata = { title: "Primeiros passos" }

export default async function OnboardingPage() {
  const { user } = await requireSession()
  const prefs = await getPreferences(user.id)
  if (prefs.onboardingCompletedAt) redirect("/inicio")

  const [accounts, categories] = await Promise.all([listAccounts(user.id), listCategories(user.id)])
  const roots: OnboardingCategory[] = categories
    .filter((c) => !c.parentId)
    .map((c) => ({
      id: c.id,
      name: c.name,
      icon: c.icon,
      color: c.color,
      kind: c.kind,
      childNames: categories.filter((s) => s.parentId === c.id).map((s) => s.name),
    }))

  return (
    <OnboardingFlow
      initialStep={prefs.onboardingStep}
      name={user.name}
      accounts={accounts.map((a) => ({ id: a.id, name: a.name }))}
      categories={roots}
      monthlyIncomeCents={prefs.monthlyIncomeCents}
    />
  )
}
