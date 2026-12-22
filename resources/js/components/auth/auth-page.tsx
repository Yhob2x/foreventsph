import type { ReactNode } from 'react'

/** Narrow, single-purpose page for sign-in and account forms. */
export function AuthPage({ title, intro, children }: { title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <section className="mx-auto w-full max-w-md px-4 py-10 sm:py-16">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      {intro && <div className="mt-2 text-muted-foreground">{intro}</div>}
      <div className="mt-8">{children}</div>
    </section>
  )
}
