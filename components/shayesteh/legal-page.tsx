import type { ReactNode } from 'react'

export type LegalSection = { title: string; body: ReactNode }

/** قالب مشترک صفحات قانونی (قوانین، حریم خصوصی، مرجوعی) */
export function LegalPage({ title, intro, sections }: { title: string; intro: string; sections: LegalSection[] }) {
  return (
    <main className="min-h-app bg-gradient-to-b from-[#ecd0ae] via-cream to-cream px-4 pt-28 pb-20 md:pt-32">
      <article className="mx-auto max-w-3xl rounded-[2rem] bg-white p-6 soft-shadow md:p-10">
        <h1 className="text-balance font-display text-3xl md:text-5xl">{title}</h1>
        <p className="mt-4 leading-8 text-muted-foreground">{intro}</p>
        {sections.map((s, i) => (
          <section key={s.title} className="mt-8">
            <h2 className="font-display text-2xl">
              <span className="text-muted-foreground">{i + 1}. </span>
              {s.title}
            </h2>
            <div className="mt-2 space-y-2 leading-8">{s.body}</div>
          </section>
        ))}
      </article>
    </main>
  )
}
