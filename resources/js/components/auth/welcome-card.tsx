import type { ReactNode } from 'react'
import { useMarket } from '@/hooks/use-market'

/**
 * Split onboarding screen (UI_UX_GUIDELINES §15): brand panel on wide screens, white card with the
 * Google identity on top. Used for the first sign-in of customers and suppliers.
 */
export function WelcomeCard({ person, intro, children }: { person: { name: string; email: string }; intro: string; children: ReactNode }) {
  const market = useMarket()
  return (
    <div className="grid min-h-[calc(100dvh-4rem)] bg-muted lg:grid-cols-2">
      <div className="hidden items-center justify-center bg-foreground p-12 text-white lg:flex">
        <div className="max-w-sm">
          <p className="text-4xl font-semibold tracking-tight">foreventsPh</p>
          <p className="mt-4 text-lg text-white/80">Event suppliers and their real work, around {market}.</p>
        </div>
      </div>
      <div className="flex items-center justify-center px-4 py-10">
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
    </div>
  )
}
