import { Link } from '@inertiajs/react'
import { ArrowRightIcon, type DafynIcon } from 'dafyn'
import type { ReactNode } from 'react'
import { AuthStage } from '@/components/auth/auth-stage'

/** The sign-in card of customers and suppliers (WP-9.48): form, what the account is for, and the way to the other sign-in. */
export function SignInCard({ title, intro, benefits, other, children }: {
  title: string
  intro: string
  benefits?: [DafynIcon, string][]
  other: { question: string; label: string; href: string }
  children: ReactNode
}) {
  return (
    <AuthStage>
      <section className="w-full max-w-md overflow-hidden bg-white sm:rounded-2xl sm:shadow-2xl">
        <div className="px-4 pt-10 pb-8 sm:px-10">
          <img src="/logo-mark.svg" alt="" className="h-9 w-auto" />
          <h1 className="mt-5 text-3xl font-bold tracking-tight text-balance">{title}</h1>
          <p className="mt-2 text-muted-foreground">{intro}</p>
          <div className="mt-7 grid gap-4">{children}</div>
          {benefits && (
            <>
              <h2 className="mt-6 text-sm font-semibold">With your account you can</h2>
              <ul className="mt-3 grid gap-3 text-sm text-muted-foreground">
                {benefits.map(([Icon, text]) => (
                  <li key={text} className="flex items-center gap-3">
                    <Icon aria-hidden="true" className="size-5 shrink-0 text-brand-strong" />
                    {text}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-4 bg-brand-subtle px-4 py-3 text-sm sm:px-10">
          <p>{other.question}</p>
          <Link href={other.href} className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-brand-strong hover:underline">
            {other.label} <ArrowRightIcon aria-hidden="true" className="size-4" />
          </Link>
        </div>
      </section>
    </AuthStage>
  )
}
