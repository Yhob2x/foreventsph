import { Link } from '@inertiajs/react'
import type { ReactNode } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { SkeletonForm } from '@/components/skeletons'
import { useMe } from '@/hooks/use-me'
import { usePageUrl } from '@/hooks/use-search-params'
import { toApiError } from '@/lib/api'

/** For pages that need the signed-in account and do not have it yet: loading, why it failed with a retry, or signed out meanwhile (the server never opens these pages for a guest). `title` is the page's own heading, `loading` its shape. */
export function MeStatus({ title, loading }: { title?: string; loading?: ReactNode }) {
  // Shown because the request failed: asking again on mount would swap this for the skeleton, fail, and loop forever.
  const me = useMe({ retryOnMount: false })
  const { pathname, search } = usePageUrl()
  const signIn = pathname.startsWith('/supplier') ? '/supplier/login' : pathname.startsWith('/admin') ? '/admin/login' : `/sign-in?redirect=${encodeURIComponent(pathname + search)}`
  if (me.isPending) {
    return (
      <section className="mx-auto w-full max-w-2xl px-4 py-10 sm:py-16">
        {title && <h1 className="mb-10 text-3xl font-semibold tracking-tight">{title}</h1>}
        {loading ?? <SkeletonForm label="Loading…" />}
      </section>
    )
  }
  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-16">
      {me.isError ? <FormAlert error={toApiError(me.error)} onRetry={() => void me.refetch()} />
        : me.data === null && <p>You are signed out. <Link href={signIn} className="inline-flex min-h-11 items-center font-semibold text-brand-strong underline">Sign in</Link></p>}
    </div>
  )
}
