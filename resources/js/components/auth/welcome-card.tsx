import type { ReactNode } from 'react'
import { AuthSplit } from '@/components/auth/auth-split'

/**
 * Split onboarding screen: supplier work on wide screens (AuthSplit), white card with the
 * Google identity on top. Used for the first sign-in of customers and suppliers.
 */
export function WelcomeCard({ person, intro, children }: { person: { name: string; email: string }; intro: string; children: ReactNode }) {
  return (
    <AuthSplit className="min-h-[calc(100dvh-4rem)] bg-muted">
      <div className="flex w-full items-center justify-center px-4 py-10">
        <section className="w-full max-w-md rounded-xl bg-white p-8 shadow-xl sm:p-10">
          <h1 className="text-3xl font-semibold tracking-tight">Welcome to foreventsPh</h1>
          <p className="mt-2 text-muted-foreground">{intro}</p>
          <div className="mt-8 flex items-center gap-4">
            <span aria-hidden="true" className="flex size-14 shrink-0 items-center justify-center rounded-full bg-brand text-xl font-semibold text-white">
              {(person.name || person.email).charAt(0).toUpperCase()}
            </span>
            <div className="min-w-0">
              <p className="truncate text-lg font-semibold">{person.name}</p>
              <p className="truncate text-sm text-muted-foreground">Signed in with Google as {person.email}</p>
            </div>
          </div>
          <div className="mt-8">{children}</div>
        </section>
      </div>
    </AuthSplit>
  )
}
