import type { ReactNode } from 'react'
import { AuthStage } from '@/components/auth/auth-stage'

/**
 * Onboarding card on supplier work (AuthStage), with the Google identity on top. Used for the first sign-in of customers and suppliers.
 */
export function WelcomeCard({ person, intro, children }: { person: { name: string; email: string }; intro: string; children: ReactNode }) {
  return (
    <AuthStage>
      <section className="w-full max-w-md bg-white px-4 py-10 sm:rounded-2xl sm:px-10 sm:shadow-2xl">
        <h1 className="text-3xl font-bold tracking-tight">Welcome to foreventsPh</h1>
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
    </AuthStage>
  )
}
