import { LEGAL } from "@/lib/legal"
import { SiteFooter } from "./site-footer"
import { SiteHeader } from "./site-header"

export type LegalSection = { id: string; title: string; body: React.ReactNode }

/** Shared layout of the Termos de Uso and the Política de Privacidade: summary, index, sections. */
export function LegalPage({
  title,
  summary,
  sections,
}: {
  title: string
  summary: React.ReactNode
  sections: LegalSection[]
}) {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 md:px-6">
        <article className="space-y-10">
          <header className="space-y-3">
            <h1 className="text-3xl font-bold md:text-4xl">{title}</h1>
            <p className="text-sm text-muted-foreground">Última atualização: {LEGAL.updatedAt}</p>
          </header>
          <section
            aria-label="Resumo"
            className="space-y-3 rounded-xl border bg-primary-soft p-5 text-primary-soft-foreground"
          >
            <h2 className="text-base font-semibold">Resumo rápido</h2>
            {summary}
          </section>
          <nav aria-label="Nesta página" className="rounded-xl border bg-card p-5">
            <h2 className="mb-3 text-base font-semibold">Nesta página</h2>
            <ol className="list-decimal space-y-1.5 pl-5 text-sm">
              {sections.map((s) => (
                <li key={s.id}>
                  <a href={`#${s.id}`} className="underline-offset-4 hover:underline">
                    {s.title}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
          {sections.map((s, i) => (
            <section
              key={s.id}
              id={s.id}
              aria-labelledby={`${s.id}-title`}
              className="scroll-mt-6 space-y-3"
            >
              <h2 id={`${s.id}-title`} className="text-xl font-semibold">
                {i + 1}. {s.title}
              </h2>
              <div className="space-y-3 leading-relaxed [&_a]:font-medium [&_a]:underline [&_a]:underline-offset-4 [&_li]:pl-1 [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-5">
                {s.body}
              </div>
            </section>
          ))}
        </article>
      </main>
      <SiteFooter />
    </div>
  )
}

/** How to reach whoever answers for the service, with an in-app fallback. */
export function ContactLine() {
  return LEGAL.contactEmail ? (
    <>
      pelo e-mail{" "}
      <a href={`mailto:${LEGAL.contactEmail}`} className="font-medium underline underline-offset-4">
        {LEGAL.contactEmail}
      </a>
    </>
  ) : (
    <>
      pelo próprio app, em <strong>Configurações › Dados</strong>
    </>
  )
}
